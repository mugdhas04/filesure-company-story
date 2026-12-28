import { useState } from 'react'
import reactLogo from './assets/react.svg'
import viteLogo from '/vite.svg'
import './App.css'


function App() {
  return (
    <main className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">
          FileSure Take-Home Project
        </p>

        <h1 className="mt-3 text-3xl font-bold text-slate-900">
          A Company's Story
        </h1>

        <p className="mt-3 text-slate-600">
          Environment setup and integration verification.
        </p>

        <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4 text-green-800">
          React and Tailwind CSS verification screen.
        </div>
      </section>
    </main>
  )
}

export default App

