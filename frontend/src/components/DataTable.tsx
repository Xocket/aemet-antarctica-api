/** Results table: sortable, paginated, unit-aware (TanStack Table). */

import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo, useState } from "react";

import type { Aggregation, Metric, Row } from "../types/api";

const METRIC_UNITS: Record<Metric, string> = {
  temperature: "°C",
  pressure: "hPa",
  speed: "m/s",
};

const columnHelper = createColumnHelper<Row>();

interface DataTableProps {
  rows: Row[];
  aggregation: Aggregation;
  types: Metric[];
}

export function DataTable({ rows, aggregation, types }: DataTableProps) {
  const [sorting, setSorting] = useState([{ id: "datetime", desc: false }]);

  const columns = useMemo(() => {
    const cols = [];
    if (aggregation === "none") {
      cols.push(
        columnHelper.accessor("station", {
          header: "Station",
          cell: (info) => info.getValue() ?? "—",
        }),
      );
    }
    cols.push(
      columnHelper.accessor("datetime", {
        header: "Datetime (Europe/Madrid)",
        cell: (info) => info.getValue(),
      }),
    );
    if (aggregation === "none") {
      cols.push(
        columnHelper.accessor("count", { header: "Count" }) as never,
      );
    } else {
      cols.push(columnHelper.accessor("count", { header: "Samples" }) as never);
    }
    for (const metric of types) {
      cols.push(
        columnHelper.accessor(
          (row) => row[metric],
          {
            id: metric,
            header: `${metric} (${METRIC_UNITS[metric]})`,
            cell: (info) => {
              const value = info.getValue() as number | null;
              return value === null || value === undefined ? "—" : value.toFixed(2);
            },
          },
        ) as never,
      );
    }
    return cols;
  }, [aggregation, types]);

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

  return (
    <div className="table-wrapper">
      <table>
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <th
                  key={header.id}
                  onClick={header.column.getToggleSortingHandler()}
                  className="sortable"
                >
                  {flexRender(header.column.columnDef.header, header.getContext())}
                  {{ asc: " ▲", desc: " ▼" }[header.column.getIsSorted() as string] ?? ""}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pagination">
        <button
          type="button"
          onClick={() => table.previousPage()}
          disabled={!table.getCanPreviousPage()}
        >
          ‹ Prev
        </button>
        <span>
          Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() || 1}
        </span>
        <button
          type="button"
          onClick={() => table.nextPage()}
          disabled={!table.getCanNextPage()}
        >
          Next ›
        </button>
      </div>
    </div>
  );
}
