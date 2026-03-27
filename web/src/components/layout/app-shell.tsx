import React from "react"
import { Link, useLocation } from "react-router-dom"
import { cn } from "@/lib/utils"

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation()

  return (
    <div className="min-h-screen bg-[var(--gray-50)]">
      {/* AppHeader */}
      <header className="fixed top-0 left-0 right-0 z-50 h-12 bg-white border-b border-border flex items-center px-4 gap-3">
        <Link to="/" className="flex items-center gap-2 cursor-pointer">
          <div className="w-7 h-7 bg-primary rounded-md flex items-center justify-center">
            <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
          </div>
          <span className="text-base font-semibold text-foreground">DeepResearch</span>
        </Link>

        <nav className="ml-8 flex items-center gap-1">
          <Link
            to="/"
            className={cn(
              "px-3 py-1.5 text-sm rounded-md transition-colors cursor-pointer",
              location.pathname === "/" || location.pathname.startsWith("/research")
                ? "text-foreground font-medium bg-accent"
                : "text-muted-foreground hover:text-foreground hover:bg-accent"
            )}
          >
            研究课题
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center text-xs font-medium text-muted-foreground">
            U
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-12">
        {children}
      </main>
    </div>
  )
}
