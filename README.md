
# Filing Intelligence — Company Story

A source-driven financial storytelling application developed for the FileSure Take-Home Assignment.

The application transforms raw company filings into an accessible financial narrative, combining financial performance, corporate milestones, data quality analysis and original filing traceability.

## Live Demo

- Website: https://filesure-company-story-vert.vercel.app
- Repository: https://github.com/mugdhas04/filesure-company-story

## Problem Statement

Company filings contain valuable information but are often difficult to interpret due to inconsistent formats, duplicate records, revised accounts, missing reporting periods and suspicious financial figures.

Filing Intelligence converts these records into a structured company story without silently correcting or inventing financial information.

## Key Features

- Company overview with financial performance indicators.
- Revenue and profit visualisations using a consistent lakh scale.
- Year-by-year company journey with corporate milestones.
- Evidence-based financial insights.
- Dedicated data quality and transparency report.
- Searchable and filterable source filing explorer.
- Original JSON inspection for every supplied filing.
- Responsive layout and keyboard-accessible navigation.
- Numerical alternatives to financial charts.
- Graceful handling of empty, invalid and incomplete datasets.

## Technology Stack

| Technology | Purpose |
|---|---|
| React 19 | User interface |
| JavaScript | Application and processing logic |
| Vite 7 | Development and production builds |
| Tailwind CSS 4 | Styling and responsive design |
| Recharts | Financial visualisations |
| Lucide React | Interface icons |
| Vitest | Automated testing |
| ESLint | Static code analysis |
| Git and GitHub | Version control |
| Vercel | Production deployment |

## System Architecture

The application separates data processing from presentation.

```mermaid
flowchart TD
    A[Original Filing JSON] --> B[Validation]
    B --> C[Normalisation]
    C --> D[Record Resolution]
    D --> E[Anomaly Detection]
    E --> F[Financial Analytics]
    F --> G[Story Builder]
    G --> H[Processed View Model]
    H --> I[React Interface]
    A --> J[Original Source Explorer]
    J --> I
```

The processing pipeline consists of independently testable JavaScript modules. React components consume the processed view model rather than implementing financial calculations directly.

No backend, database, external AI API or environment variables are required.

## Project Structure

```text
filesure-company-story/
├── public/
│   └── data/
│       └── filings.json
├── src/
│   ├── components/
│   │   ├── CompanyOverview.jsx
│   │   ├── FinancialOverview.jsx
│   │   ├── CompanyTimeline.jsx
│   │   ├── KeyInsights.jsx
│   │   ├── DataQualityPanel.jsx
│   │   ├── FilingExplorer.jsx
│   │   └── SectionNavigation.jsx
│   ├── config/
│   │   └── constants.js
│   ├── hooks/
│   │   └── useCompanyStory.js
│   ├── lib/
│   │   ├── validation.js
│   │   ├── normalization.js
│   │   ├── recordResolution.js
│   │   ├── anomalyDetection.js
│   │   ├── financialAnalytics.js
│   │   ├── storyBuilder.js
│   │   └── processFilings.js
│   ├── utils/
│   │   ├── financialYear.js
│   │   └── formatters.js
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── tests/
├── ai-chats/
├── package.json
├── vite.config.js
└── README.md
```

## Data Quality and Handling Decisions

The supplied dataset contains 19 original filing records.

After duplicate and revision resolution:

- 18 unique records.
- 17 effective records.
- 9 financial years represented in the reporting timeline.
- 8 financial years with available accounts.
- 1 financial year with missing accounts.

### Detected Data Problems

| Problem | Handling Decision |
|---|---|
| Inconsistent date formats | Explicitly parse and standardise dates without changing the calendar date. |
| Duplicate filing S1081 | Exclude the equivalent duplicate from calculations while preserving both original records. |
| Mixed monetary units | Convert rupees, lakhs and crores into canonical INR values. |
| Missing FY 2020-21 accounts | Represent financial information as unavailable rather than zero. |
| Revised FY 2021-22 accounts | Use the explicitly revised filing S1171 and preserve the earlier filing S1166. |
| Loan chronology inconsistency | Flag the inconsistent chronology without changing dates or assuming repayment status. |
| Suspicious FY 2023-24 figures | Retain reported values and display contextual warnings. |
| Unordered source records | Sort derived views without modifying the original dataset. |
| Sparse annual returns | Report only available shareholder information without estimating missing years. |

### Data Quality Summary

| Classification | Count |
|---|---:|
| Total findings | 21 |
| Normalised | 16 |
| Resolved | 2 |
| Requires review | 3 |

These findings distinguish safe processing operations from unresolved data quality concerns.

## Financial Reporting Principles

- Original source records remain unchanged.
- Financial calculations use canonical INR values.
- Charts consistently display values in lakhs.
- Financial years and filing dates are treated separately.
- Missing values are not estimated.
- Legitimate zero values are preserved.
- Negative profit is represented as a loss.
- Unsupported monetary units are not assumed.
- Suspicious figures are not silently corrected.
- Year-on-year growth is not calculated across missing reporting years.
- Every original filing remains available for inspection.

## Anomaly Detection

The application uses configurable, rule-based revenue anomaly detection.

The configured thresholds are:

- Revenue decline of at least 90%.
- Revenue increase of at least 900%.

These thresholds identify unusually large financial movements for review. They are application heuristics, not formal accounting standards or proof of incorrect reporting.

The application preserves suspicious reported values and propagates warnings into relevant financial insights and visualisations.

## Testing and Quality Assurance

The automated test suite contains 482 passing tests across 10 test files.

| Test Module | Tests |
|---|---:|
| Environment setup | 2 |
| Constants | 23 |
| Financial year utilities | 105 |
| Validation | 101 |
| Normalisation | 99 |
| Record resolution | 29 |
| Anomaly detection | 33 |
| Financial analytics | 53 |
| Story builder regression tests | 6 |
| Processing pipeline integration | 31 |
| Total | 482 |

Manual verification also covered:

- Empty datasets.
- Invalid dataset structures.
- Malformed JSON.
- Missing financial values.
- Unsupported monetary units.
- Zero revenue and negative profit.
- Long company names.
- Synthetic datasets containing 500 filings.
- Responsive layouts.
- Keyboard navigation.
- Search, sorting and filtering.
- Restoration of the original dataset.

The automated tests primarily cover processing logic and financial correctness. Interface interactions were verified manually.

## Performance and Accessibility

The financial visualisation component is lazy-loaded to separate the charting dependencies from the main application bundle.

Accessibility considerations include:

- Semantic HTML sections.
- Keyboard-accessible navigation.
- Visible focus indicators.
- Skip-to-content navigation.
- Native expandable disclosure controls.
- Text-based warning indicators.
- Numerical alternatives to charts.
- Responsive mobile layouts.
- Reduced-motion support.

## Local Installation

### Prerequisites

- Node.js 22
- npm
- Git

### Clone the Repository

```bash
git clone https://github.com/mugdhas04/filesure-company-story.git
cd filesure-company-story
```

### Install Dependencies

```bash
npm ci
```

### Start Development Server

```bash
npm run dev
```

### Run Automated Tests

```bash
npm test
```

### Run ESLint

```bash
npm run lint
```

### Generate Production Build

```bash
npm run build
```

### Preview Production Build

```bash
npm run preview
```

## AI-Assisted Development

AI was used as a collaborative development tool throughout the project.

The development process involved:

- Establishing data-handling rules before implementation.
- Reviewing architectural decisions.
- Generating code incrementally.
- Verifying processing contracts.
- Testing generated implementations.
- Identifying and correcting implementation flaws.
- Reviewing accessibility and responsive behaviour.
- Optimising production bundle structure.

### Example of an AI-Generated Implementation Flaw

During code review, the story builder was found to contain fallbacks to original raw filing values.

These fallbacks could reintroduce values that had already been rejected by the validation and normalisation layers.

The implementation was corrected so that narratives consume validated, normalised values only.

Six regression tests were added to protect this architectural boundary.

The complete AI conversation records and share links are included in the `ai-chats/` directory.

## Limitations

- The application analyses supplied records and does not independently verify company filings.
- Financial anomalies are identified using configurable heuristics.
- Missing reporting periods cannot be reconstructed without additional evidence.
- Filing dates do not necessarily represent the exact dates of underlying corporate events.
- The application is client-side and intended for reasonably sized filing datasets.
- Financial insights describe reported information rather than establishing causation or predicting future performance.

## Author

Mugdha Sonawane

- GitHub: https://github.com/mugdhas04
- LinkedIn: https://www.linkedin.com/in/mugdha-sonawane-5873162b9/

Developed for the FileSure Take-Home Assignment.
