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
      {/* Paste modal */}
      {showPasteModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 rounded-xl p-4 w-full max-w-md space-y-3">
            <h3 className="font-semibold">Paste items</h3>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={8}
              placeholder="One item per line, e.g. Rice 5kg 250"
              className="w-full bg-neutral-800 rounded-lg p-2 text-sm outline-none"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => {
                  setShowPasteModal(false);
                  setPasteText('');
                }}
                className="px-4 py-2 rounded-lg bg-neutral-800 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handlePasteImport}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-sm font-medium"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trash modal */}
      {showTrashModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 rounded-xl p-4 w-full max-w-md space-y-3 max-h-[80vh] overflow-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold">Trash</h3>
              <button
                onClick={() => setShowTrashModal(false)}
                className="p-1 text-neutral-400"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {trashEntries.length === 0 ? (
              <p className="text-sm text-neutral-500 py-4 text-center">
                Trash is empty.
              </p>
            ) : (
              <ul className="space-y-2">
                {trashEntries.map((entry) => (
                  <li
                    key={entry.id}
                    className="bg-neutral-800 rounded-lg p-2 flex items-center gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm">{entry.items}</p>
                      <p className="text-xs text-neutral-400">
                        MVR {entry.amount.toLocaleString()}
                      </p>
                    </div>
                    <button
                      onClick={() => handleRestoreFromTrash(entry.id)}
                      disabled={trashBusyId === entry.id}
                      className="text-xs px-2 py-1 rounded bg-emerald-600 disabled:opacity-50"
                    >
                      Restore
                    </button>
                    <button
                      onClick={() => handlePermanentDelete(entry.id)}
                      disabled={trashBusyId === entry.id}
                      className="text-xs px-2 py-1 rounded bg-red-600 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Budget modal */}
      {showBudgetModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 rounded-xl p-4 w-full max-w-sm space-y-3">
            <h3 className="font-semibold">Monthly budget</h3>
            <input
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              type="number"
              placeholder="e.g. 5000"
              className="w-full bg-neutral-800 rounded-lg px-3 py-2 text-sm outline-none"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowBudgetModal(false)}
                className="px-4 py-2 rounded-lg bg-neutral-800 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={saveBudget}
                disabled={savingBudget}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-sm font-medium disabled:opacity-50"
              >
                {savingBudget ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
