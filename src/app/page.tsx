{tab === 'export' && (
  <>
    {/* Theme picker */}
    <div className="flex items-center gap-2 flex-wrap">
      <Palette className="w-4 h-4 text-neutral-400" />
      <div className="flex gap-2 flex-wrap">
        {(Object.keys(THEME_CONFIG) as ExportTheme[]).map((theme) => {
          const cfg = THEME_CONFIG[theme];
          const active = exportTheme === theme;
          return (
            <button
              key={theme}
              onClick={() => handleSelectTheme(theme)}
              className={`px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
                active
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
              {cfg.label}
            </button>
          );
        })}
      </div>
    </div>

    {/* Export card (table layout matching THEME_CONFIG) */}
    <div className="overflow-auto">
      <div className={THEME_CONFIG[exportTheme].frame}>
        <div
          ref={exportCardRef}
          className={THEME_CONFIG[exportTheme].wrapper}
        >
          {/* Banner */}
          <div className={THEME_CONFIG[exportTheme].banner}>
            <span className={THEME_CONFIG[exportTheme].brand}>HOMEKART</span>
            <span className={THEME_CONFIG[exportTheme].month}>
              {formatMonthLabel(monthKey)}
            </span>
          </div>

          {/* Table */}
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className={THEME_CONFIG[exportTheme].theadRow}>
                <th
                  className={`w-10 text-center px-2 py-2 ${THEME_CONFIG[exportTheme].thCell}`}
                >
                  #
                </th>
                <th
                  className={`text-left px-2.5 py-2 ${THEME_CONFIG[exportTheme].thCell}`}
                >
                  Item
                </th>
                <th
                  className={`text-right px-2.5 py-2 ${THEME_CONFIG[exportTheme].thCell}`}
                >
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr className={THEME_CONFIG[exportTheme].rowEven}>
                  <td
                    colSpan={3}
                    className={`py-6 text-center text-xs opacity-60 ${THEME_CONFIG[exportTheme].tdItem}`}
                  >
                    No items this month.
                  </td>
                </tr>
              ) : (
                entries.map((entry, idx) => (
                  <tr
                    key={entry.id}
                    className={
                      idx % 2 === 0
                        ? THEME_CONFIG[exportTheme].rowEven
                        : THEME_CONFIG[exportTheme].rowOdd
                    }
                  >
                    <td className={THEME_CONFIG[exportTheme].tdIndex}>
                      {idx + 1}
                    </td>
                    <td className={THEME_CONFIG[exportTheme].tdItem}>
                      {entry.items}
                    </td>
                    <td className={THEME_CONFIG[exportTheme].tdAmount}>
                      MVR {entry.amount.toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className={THEME_CONFIG[exportTheme].footerRow}>
                <td
                  colSpan={2}
                  className={THEME_CONFIG[exportTheme].footerLabel}
                >
                  Total
                </td>
                <td className={THEME_CONFIG[exportTheme].footerAmount}>
                  MVR {totalAmount.toLocaleString()}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>

    {/* Actions */}
    <div className="flex gap-2">
      <button
        onClick={handleExport}
        disabled={isExporting}
        className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <FileSpreadsheet className="w-4 h-4" />
        {isExporting ? 'Exporting...' : 'Export as PNG'}
      </button>
      <button
        onClick={fetchEntries}
        className="px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700"
        aria-label="Refresh"
      >
        <RefreshCw className="w-4 h-4" />
      </button>
    </div>
  </>
)}
