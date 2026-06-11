"use client";

import { useState } from "react";

interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onDateChange: (start: string, end: string) => void;
}

export default function DateRangePicker({
  startDate,
  endDate,
  onDateChange,
}: DateRangePickerProps) {
  const [start, setStart] = useState(startDate);
  const [end, setEnd] = useState(endDate);

  const handleApply = () => {
    onDateChange(start, end);
  };

  const setLastDays = (days: number) => {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const newStart = startDate.toISOString().split("T")[0];
    const newEnd = endDate.toISOString().split("T")[0];

    setStart(newStart);
    setEnd(newEnd);
    onDateChange(newStart, newEnd);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2">
        <label className="text-gray-400 text-sm">From:</label>
        <input
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          className="bg-gray-700 text-white border border-gray-600 rounded px-3 py-2 text-sm focus:border-green-500 focus:outline-none"
        />
      </div>
      <div className="flex items-center gap-2">
        <label className="text-gray-400 text-sm">To:</label>
        <input
          type="date"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          className="bg-gray-700 text-white border border-gray-600 rounded px-3 py-2 text-sm focus:border-green-500 focus:outline-none"
        />
      </div>
      <button
        onClick={handleApply}
        className="bg-green-700 hover:bg-green-600 text-white px-4 py-2 rounded text-sm transition-colors"
      >
        Apply
      </button>
      <div className="flex gap-2">
        <button
          onClick={() => setLastDays(7)}
          className="bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded text-sm transition-colors"
        >
          7 Days
        </button>
        <button
          onClick={() => setLastDays(14)}
          className="bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded text-sm transition-colors"
        >
          14 Days
        </button>
        <button
          onClick={() => setLastDays(21)}
          className="bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded text-sm transition-colors"
        >
          21 Days
        </button>
      </div>
    </div>
  );
}