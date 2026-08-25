/** Calibrated scientific Data Table with split Date/Time, chronological sort, and tabular figures. */

import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import React, { useMemo, useState } from "react";

import { useSettings } from "../context/SettingsContext";
import type { Aggregation, Metric, Row } from "../types/api";
import {
  detectDstTransition,
  extractOffset,
  formatDate,
  formatMetric,
  formatTime,
  METRIC_LABELS,
  METRIC_UNITS,
} from "../utils/formatters";

interface DataTableProps {
  rows: Row[];
  aggregation: Aggregation;
  types: Metric[];
}

const columnHelper = createColumnHelper<Row>();

export const DataTable = React.memo(function DataTable({ rows, aggregation, types }: DataTableProps) {
  const { timeFormat, decimalPrecision, decimalSeparator } = useSettings();

  // DEFAULT SORT: Chronological ascending by date (earliest first)
  const [sorting, setSorting] = useState<SortingState>([{ id: "date", desc: false }]);

  const dstInfo = useMemo(() => detectDstTransition(rows), [rows]);

  const activeMetrics = useMemo(() => {
    return types.length > 0 ? types : (["temperature", "pressure", "speed"] as Metric[]);
  }, [types]);

  const columns = useMemo(() => {
    const cols = [];

    // Station Name (shown when raw records are present)
    if (aggregation === "none") {
      cols.push(
        columnHelper.accessor("station", {
          header: "Station",
          cell: (info) => <span className="cell-station">{info.getValue() ?? "—"}</span>,
        }),
      );
    }

    // Split Date Column
    cols.push(
      columnHelper.accessor("datetime", {
        id: "date",
        header: "Date",
        cell: (info) => (
          <span className="cell-date font-tabular">{formatDate(info.getValue())}</span>
        ),
      }),
    );

    // Split Time Column (with DST offset badge if range crosses DST)
    cols.push(
      columnHelper.accessor("datetime", {
        id: "time",
        header: `Time (${rows.length > 0 && rows[0].datetime.includes("+02:00") ? "CEST" : "CET"})`,
        cell: (info) => {
          const val = info.getValue();
          const timeStr = formatTime(val, timeFormat);
          const offsetStr = extractOffset(val);
          return (
            <div className="cell-time-wrapper font-tabular">
              <span className="cell-time">{timeStr}</span>
              {dstInfo.hasTransition && offsetStr ? (
                <span className="cell-dst-offset">{offsetStr}</span>
              ) : null}
            </div>
          );
        },
      }),
    );

    // Sample count / measurement count
    if (aggregation !== "none") {
      cols.push(
        columnHelper.accessor("count", {
          header: "Samples",
          cell: (info) => (
            <span className="cell-samples font-tabular">{info.getValue() ?? 1}</span>
          ),
        }),
      );
    }

    // Dynamic Metric Columns
    for (const metric of activeMetrics) {
      const label = METRIC_LABELS[metric];
      const unit = METRIC_UNITS[metric];
      cols.push(
        columnHelper.accessor(metric, {
          id: metric,
          header: `${label} (${unit})`,
          cell: (info) => {
            const rawVal = info.getValue() as number | null | undefined;
            const formatted = formatMetric(rawVal, metric, decimalPrecision, decimalSeparator);
            return (
              <span className={`cell-metric cell-metric-${metric} font-tabular`}>
                {formatted}
              </span>
            );
          },
        }),
      );
    }

    return cols;
  }, [aggregation, activeMetrics, decimalPrecision, decimalSeparator, timeFormat, dstInfo, rows]);

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
  });

  const pageIndex = table.getState().pagination.pageIndex;
  const pageSize = table.getState().pagination.pageSize;
  const pageCount = table.getPageCount() || 1;
  const totalRows = rows.length;

  const startRow = pageIndex * pageSize + 1;
  const endRow = Math.min((pageIndex + 1) * pageSize, totalRows);

  return (
    <div className="data-table-card" data-testid="data-table">
      <div className="table-responsive-container">
        <table className="precision-table">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const isSorted = header.column.getIsSorted();
                  const isSortable = header.column.getCanSort();
                  const isNumeric = ["temperature", "pressure", "speed", "count", "samples"].includes(
                    header.id,
                  );

                  return (
                    <th
                      key={header.id}
                      onClick={isSortable ? header.column.getToggleSortingHandler() : undefined}
                      className={`${isSortable ? "sortable" : ""} ${isNumeric ? "text-right" : ""}`}
                    >
                      <div className="th-inner">
                        <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
                        {isSorted ? (
                          <span className="sort-indicator">{isSorted === "asc" ? " ▲" : " ▼"}</span>
                        ) : isSortable ? (
                          <span className="sort-idle"> ⇅</span>
                        ) : null}
                      </div>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => {
                  const isNumeric = ["temperature", "pressure", "speed", "count", "samples"].includes(
                    cell.column.id,
                  );
                  return (
                    <td key={cell.id} className={isNumeric ? "text-right" : ""}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="table-pagination-bar">
        <div className="pagination-info">
          Showing <strong>{startRow}–{endRow}</strong> of <strong>{totalRows}</strong> observations
        </div>

        <div className="pagination-right-group">
          <div className="pagination-page-size-picker">
            <label htmlFor="page-size-select" className="page-size-label">Rows per page:</label>
            <select
              id="page-size-select"
              className="page-size-select font-tabular"
              value={table.getState().pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={250}>250</option>
            </select>
          </div>

          <div className="pagination-controls">
            <button
              type="button"
              className="page-btn"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              title="Previous Page"
            >
              ‹ Prev
            </button>

            <div className="page-jump-container font-tabular">
              <span>Page</span>
              <input
                type="number"
                min={1}
                max={pageCount}
                defaultValue={pageIndex + 1}
                key={pageIndex}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const val = Number((e.target as HTMLInputElement).value);
                    if (val >= 1 && val <= pageCount) {
                      table.setPageIndex(val - 1);
                    }
                  }
                }}
                onBlur={(e) => {
                  const val = Number(e.target.value);
                  if (val >= 1 && val <= pageCount) {
                    table.setPageIndex(val - 1);
                  }
                }}
                className="page-jump-input font-tabular"
                aria-label="Page number input"
              />
              <span>of <strong>{pageCount}</strong></span>
            </div>

            <button
              type="button"
              className="page-btn"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              title="Next Page"
            >
              Next ›
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
