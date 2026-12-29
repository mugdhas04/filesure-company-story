
import {
  FILING_TYPES,
  RESOLUTION_STATUS,
  ISSUE_CODES,
  ISSUE_SEVERITY,
  ISSUE_STATUS,
} from '../config/constants.js'

const STATUS = RESOLUTION_STATUS

/**
 * Produces a deterministic representation of JSON data,
 * independent of object property ordering.
 */
function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }

  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableStringify(value[key])}`
      )
      .join(',')}}`
  }

  return JSON.stringify(value)
}

/**
 * Compare original filing content after safe date
 * standardisation. Unknown and invalid fields remain
 * part of the comparison.
 */
function semanticSignature(record) {
  const content = structuredClone(record.originalRecord)

  if (record.filingDate !== null) {
    content.filed = record.filingDate
  }

  if (record.reportedFinancialYear !== null) {
    content.financial_year = record.reportedFinancialYear
  }

  return stableStringify(content)
}

function groupBy(records, getKey) {
  const groups = new Map()

  for (const record of records) {
    const key = getKey(record)

    if (key === null || key === undefined) {
      continue
    }

    if (!groups.has(key)) {
      groups.set(key, [])
    }

    groups.get(key).push(record)
  }

  return groups
}

function isExplicitRevision(record) {
  return (
    typeof record.note === 'string' &&
    /^(revised|revised accounts|revised financial statements)$/i
      .test(record.note.trim())
  )
}

function createIssue({
  code,
  message,
  records,
  severity = ISSUE_SEVERITY.WARNING,
  status = ISSUE_STATUS.FLAGGED,
  field = null,
  evidence = {},
}) {
  const first = records[0]

  return {
    code,
    message,
    severity,
    status,
    field,
    filingId: first?.filingId ?? null,
    sourceIndex: first?.sourceIndex ?? null,

    evidence: {
      ...evidence,
      filingIds: records.map((record) => record.filingId),
      sourceIndices: records.map((record) => record.sourceIndex),
    },
  }
}

function markRecord(record, status, relatedRecords = []) {
  record.resolutionStatus = status

  record.relatedSourceIndices = [
    ...new Set([
      ...record.relatedSourceIndices,
      ...relatedRecords
        .filter(
          (item) => item.sourceIndex !== record.sourceIndex
        )
        .map((item) => item.sourceIndex),
    ]),
  ]
}

/**
 * Resolves duplicates and competing accounts without
 * mutating the supplied normalised records.
 */
export function resolveRecords(inputRecords) {
  const records = structuredClone(inputRecords).map(
    (record) => ({
      ...record,
      resolutionStatus: record.isUsable
        ? STATUS.EFFECTIVE
        : STATUS.UNUSABLE,
      relatedSourceIndices: [],
    })
  )

  const issues = []
  const unresolvedYears = new Set()

  function addIssue(issue, affectedRecords) {
    issues.push(issue)

    for (const record of affectedRecords) {
      record.issues.push(structuredClone(issue))
    }
  }

  // STEP 1: Resolve records sharing the same filing ID.

  const idGroups = groupBy(
    records.filter((record) => record.isUsable),
    (record) => record.filingId
  )

  for (const group of idGroups.values()) {
    if (group.length < 2) continue

    const signatures = new Set(
      group.map(semanticSignature)
    )

    if (signatures.size === 1) {
      const ordered = [...group].sort(
        (a, b) => a.sourceIndex - b.sourceIndex
      )

      const [canonical, ...duplicates] = ordered

      markRecord(canonical, STATUS.EFFECTIVE, duplicates)

      for (const duplicate of duplicates) {
        markRecord(duplicate, STATUS.DUPLICATE, [canonical])
      }

      addIssue(
        createIssue({
          code: ISSUE_CODES.DUPLICATE_FILING,
          message:
            'Identical filings share the same ID. One record is retained for calculations.',
          records: ordered,
          severity: ISSUE_SEVERITY.INFO,
          status: ISSUE_STATUS.RESOLVED,
          field: 'id',
          evidence: {
            retainedSourceIndex: canonical.sourceIndex,
            excludedSourceIndices: duplicates.map(
              (record) => record.sourceIndex
            ),
          },
        }),
        ordered
      )
    } else {
      for (const record of group) {
        markRecord(record, STATUS.UNRESOLVED, group)

        if (
          record.filingType === FILING_TYPES.ACCOUNTS &&
          record.reportedFinancialYear !== null
        ) {
          unresolvedYears.add(record.reportedFinancialYear)
        }
      }

      addIssue(
        createIssue({
          code: ISSUE_CODES.CONFLICTING_DUPLICATE,
          message:
            'Filings share an ID but contain different information. No version was selected.',
          records: group,
          severity: ISSUE_SEVERITY.ERROR,
          field: 'id',
        }),
        group
      )
    }
  }

  // STEP 2: Accounts without a valid reporting year
  // cannot contribute to annual financial calculations.

  for (const record of records) {
    if (
      record.resolutionStatus === STATUS.EFFECTIVE &&
      record.filingType === FILING_TYPES.ACCOUNTS &&
      record.reportedFinancialYear === null
    ) {
      markRecord(record, STATUS.UNRESOLVED)
    }
  }

  // STEP 3: Group remaining accounts by reported FY.

  const accountGroups = groupBy(
    records.filter(
      (record) =>
        record.filingType === FILING_TYPES.ACCOUNTS &&
        record.resolutionStatus === STATUS.EFFECTIVE
    ),
    (record) => record.reportedFinancialYear
  )

  for (const [year, group] of accountGroups.entries()) {
    // An unresolved ID conflict must not be bypassed
    // by selecting another account from the same FY.
    if (unresolvedYears.has(year)) {
      for (const record of group) {
        markRecord(record, STATUS.UNRESOLVED, group)
      }

      continue
    }

    if (group.length === 1) continue

    const revisions = group.filter(isExplicitRevision)

    const revised =
      revisions.length === 1 ? revisions[0] : null

    const originals = group.filter(
      (record) => record !== revised
    )

    const canResolve =
      revised !== null &&
      revised.filingDate !== null &&
      originals.every(
        (record) =>
          record.filingDate !== null &&
          record.filingDate < revised.filingDate
      )

    if (canResolve) {
      markRecord(revised, STATUS.EFFECTIVE, originals)

      for (const original of originals) {
        markRecord(original, STATUS.SUPERSEDED, [revised])
      }

      addIssue(
        createIssue({
          code: ISSUE_CODES.REVISED_ACCOUNTS,
          message:
            'An explicitly revised accounts filing supersedes earlier accounts for the same financial year.',
          records: [revised, ...originals],
          severity: ISSUE_SEVERITY.INFO,
          status: ISSUE_STATUS.RESOLVED,
          field: 'note',
          evidence: {
            financialYear: year,
            selectedFilingId: revised.filingId,
            selectedSourceIndex: revised.sourceIndex,
            supersededFilingIds: originals.map(
              (record) => record.filingId
            ),
            revisedRevenueInr: revised.revenueInr,
            revisedProfitInr: revised.profitInr,
            previousAccounts: originals.map((record) => ({
              filingId: record.filingId,
              revenueInr: record.revenueInr,
              profitInr: record.profitInr,
            })),
          },
        }),
        group
      )
    } else {
      unresolvedYears.add(year)

      for (const record of group) {
        markRecord(record, STATUS.UNRESOLVED, group)
      }

      addIssue(
        createIssue({
          code: ISSUE_CODES.CONFLICTING_ACCOUNTS,
          message:
            'Multiple accounts exist for this financial year without sufficient evidence to select one.',
          records: group,
          severity: ISSUE_SEVERITY.ERROR,
          field: 'financial_year',
          evidence: {
            financialYear: year,
          },
        }),
        group
      )
    }
  }

  // STEP 4: Construct the derived record collections.

  const uniqueRecords = records.filter(
    (record) =>
      record.resolutionStatus !== STATUS.DUPLICATE
  )

  const effectiveRecords = records.filter(
    (record) =>
      record.resolutionStatus === STATUS.EFFECTIVE
  )

  const effectiveAccounts = effectiveRecords.filter(
    (record) =>
      record.filingType === FILING_TYPES.ACCOUNTS
  )

  return {
    records,
    uniqueRecords,
    effectiveRecords,
    effectiveAccounts,

    unresolvedFinancialYears: [...unresolvedYears].sort(),

    issues,

    statistics: {
      rawRecordCount: records.length,
      uniqueRecordCount: uniqueRecords.length,
      effectiveRecordCount: effectiveRecords.length,
      effectiveAccountsCount: effectiveAccounts.length,

      duplicateCount: records.filter(
        (record) =>
          record.resolutionStatus === STATUS.DUPLICATE
      ).length,

      supersededCount: records.filter(
        (record) =>
          record.resolutionStatus === STATUS.SUPERSEDED
      ).length,

      unresolvedCount: records.filter(
        (record) =>
          record.resolutionStatus === STATUS.UNRESOLVED
      ).length,
    },
  }
}
