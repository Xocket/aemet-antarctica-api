/** GitHub-style Split Download Button (CSV / JSON options with label updates). */

import { useEffect, useRef, useState } from "react";

import { observationsPath } from "../api/client";
import type { QueryFilters } from "../types/api";
import type { DownloadFormat } from "../types/settings";
import { IconCheck, IconChevronDown, IconDownload } from "./Icons";

interface DownloadSplitButtonProps {
  filters: QueryFilters;
  disabled?: boolean;
}

export function DownloadSplitButton({ filters, disabled }: DownloadSplitButtonProps) {
  const [format, setFormat] = useState<DownloadFormat>("csv");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const downloadUrl = observationsPath(filters, format);

  const handleSelectFormat = (nextFormat: DownloadFormat) => {
    setFormat(nextFormat);
    setIsOpen(false);
  };

  return (
    <div className="split-button-container" ref={containerRef}>
      {/* Primary Action Button */}
      <a
        href={disabled ? undefined : downloadUrl}
        download={format === "csv" ? "aemet_antarctica_observations.csv" : undefined}
        target={format === "json" ? "_blank" : undefined}
        rel="noopener noreferrer"
        className={`split-btn-main ${disabled ? "disabled" : ""}`}
        aria-label={`Download dataset as ${format.toUpperCase()}`}
      >
        <IconDownload size={14} className="split-btn-icon" />
        <span>Download {format.toUpperCase()}</span>
      </a>

      {/* Chevron Trigger */}
      <button
        type="button"
        className={`split-btn-chevron ${isOpen ? "active" : ""} ${disabled ? "disabled" : ""}`}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label="Select download format"
        disabled={disabled}
      >
        <IconChevronDown size={14} />
      </button>

      {/* Format Selector Dropdown Menu */}
      {isOpen ? (
        <div className="split-dropdown-menu" role="menu">
          <button
            type="button"
            className={`split-menu-item ${format === "csv" ? "selected" : ""}`}
            onClick={() => handleSelectFormat("csv")}
            role="menuitem"
          >
            <div className="split-menu-text">
              <span className="split-menu-title">CSV Spreadsheet (.csv)</span>
              <span className="split-menu-desc">Standard table format for Excel &amp; pandas</span>
            </div>
            {format === "csv" ? <IconCheck size={14} className="split-menu-check" /> : null}
          </button>

          <button
            type="button"
            className={`split-menu-item ${format === "json" ? "selected" : ""}`}
            onClick={() => handleSelectFormat("json")}
            role="menuitem"
          >
            <div className="split-menu-text">
              <span className="split-menu-title">JSON Envelope (.json)</span>
              <span className="split-menu-desc">Complete metadata envelope &amp; raw objects</span>
            </div>
            {format === "json" ? <IconCheck size={14} className="split-menu-check" /> : null}
          </button>
        </div>
      ) : null}
    </div>
  );
}
