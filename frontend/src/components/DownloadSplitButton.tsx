/** GitHub-style Split Download Button with direct CSV and JSON file downloads. */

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
  const [isDownloading, setIsDownloading] = useState(false);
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

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (disabled || isDownloading) return;

    try {
      setIsDownloading(true);
      const url = observationsPath(filters, format);
      const filename = `aemet_antarctica_${filters.station}_${format}.${format}`;

      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Direct download error:", err);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSelectFormat = (nextFormat: DownloadFormat) => {
    setFormat(nextFormat);
    setIsOpen(false);
  };

  return (
    <div className="split-button-container" ref={containerRef}>
      {/* Primary Action Button */}
      <button
        type="button"
        onClick={handleDownload}
        disabled={disabled || isDownloading}
        className={`split-btn-main ${disabled ? "disabled" : ""}`}
        aria-label={`Download dataset as ${format.toUpperCase()}`}
      >
        <IconDownload size={14} className="split-btn-icon" />
        <span>{isDownloading ? "Downloading…" : `Download ${format.toUpperCase()}`}</span>
      </button>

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

      {/* Dropdown Menu */}
      {isOpen ? (
        <div className="split-dropdown-menu" role="menu">
          <button
            type="button"
            className={`split-dropdown-item ${format === "csv" ? "active" : ""}`}
            onClick={() => handleSelectFormat("csv")}
            role="menuitem"
          >
            <div className="item-text">
              <span className="item-title">CSV</span>
              <span className="item-desc">Tabular raw / aggregated values</span>
            </div>
            {format === "csv" ? <IconCheck size={14} className="item-check" /> : null}
          </button>

          <button
            type="button"
            className={`split-dropdown-item ${format === "json" ? "active" : ""}`}
            onClick={() => handleSelectFormat("json")}
            role="menuitem"
          >
            <div className="item-text">
              <span className="item-title">JSON</span>
              <span className="item-desc">Direct structured JSON format</span>
            </div>
            {format === "json" ? <IconCheck size={14} className="item-check" /> : null}
          </button>
        </div>
      ) : null}
    </div>
  );
}
