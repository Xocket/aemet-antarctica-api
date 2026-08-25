/**
 * Scientific Geographic Location Modal for South Shetland Islands.
 * Provides intentional, focused geographic exploration without cluttering the primary analytics surface.
 */

import { useEffect } from "react";

import { PolarMap } from "./PolarMap";

interface LocationMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedStation: string;
  onSelectStation: (stationSlug: string) => void;
  disabled?: boolean;
}

export function LocationMapModal({
  isOpen,
  onClose,
  selectedStation,
  onSelectStation,
  disabled,
}: LocationMapModalProps) {
  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelect = (slug: string) => {
    onSelectStation(slug);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="location-map-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-row">
          <div className="modal-title-group">
            <h3 className="modal-title">Observation Stations Map</h3>
            <p className="modal-subtitle">
              South Shetland Islands · Click an island or station to select
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Map Modal"
          >
            ✕
          </button>
        </div>

        <div className="modal-map-body">
          <PolarMap
            selectedStation={selectedStation}
            onSelectStation={handleSelect}
            disabled={disabled}
          />
        </div>
      </div>
    </div>
  );
}
