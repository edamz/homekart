<div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-sm overflow-hidden">
              {filteredEntries.map((entry, idx) => {
                const realIndex = entries.findIndex((e) => e.id === entry.id);
                const isSearching = searchQuery.trim() !== '';
                const prevEntry = idx > 0 ? filteredEntries[idx - 1] : null;
                const isNewDateGroup =
                  !isSearching &&
                  entry.entry_date &&
                  entry.entry_date !== prevEntry?.entry_date;

                const daySubtotal = isNewDateGroup
                  ? filteredEntries
                      .filter((e) => e.entry_date === entry.entry_date)
                      .reduce((sum, e) => sum + e.amount, 0)
                  : 0;

                const formattedShortDate = formatEntryDate(entry.entry_date);

                return (
                  <React.Fragment key={entry.id}>
                    {/* Compact date-group header with day subtotal near the price */}
                    {isNewDateGroup && (
                      <div className="px-3 py-1.5 bg-slate-50/90 border-t border-slate-100 first:border-t-0 flex items-center justify-between text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            if (formattedShortDate) setSearchQuery(formattedShortDate);
                          }}
                          className="font-bold text-slate-600 hover:text-emerald-700 transition"
                          title="Filter by this date"
                        >
                          {formattedShortDate}
                        </button>
                        <span className="font-bold text-slate-500 tabular-nums">
                          Day total: {daySubtotal.toLocaleString()}
                        </span>
                      </div>
                    )}

                    <div
                      className={`p-2.5 flex items-start gap-2 ${
                        editingId === entry.id ? 'bg-emerald-50/60' : ''
                      }`}
                    >
                      <span className="w-6 shrink-0 pt-1 text-center text-xs font-bold text-slate-400 tabular-nums">
                        {isSearching ? idx + 1 : realIndex + 1}
                      </span>

                      {editingId === entry.id ? (
                        <div className="min-w-0 flex-1 flex flex-col gap-2">
                          <input
                            type="text"
                            value={editItems}
                            onChange={(e) => setEditItems(e.target.value)}
                            placeholder="Items"
                            className="w-full min-w-0 bg-white border border-emerald-500 rounded-md px-2.5 py-1.5 text-base text-slate-900 focus:outline-none"
                          />
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <input
                              type="number"
                              inputMode="decimal"
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              placeholder="Amount"
                              className="w-24 min-w-0 bg-white border border-emerald-500 rounded-md px-2 py-1.5 text-base font-semibold text-slate-900 tabular-nums focus:outline-none"
                            />
                            <input
                              type="date"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              aria-label="Entry date"
                              className="min-w-0 bg-white border border-emerald-500 rounded-md px-2 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none"
                            />
                            <div className="flex items-center gap-1 shrink-0">
                              {!isSearching && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => moveEntry(realIndex, -1)}
                                    disabled={realIndex === 0 || isReordering}
                                    className="p-1.5 bg-white border border-slate-300 disabled:opacity-30 text-slate-600 rounded-md active:scale-95"
                                    title="Move up"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moveEntry(realIndex, 1)}
                                    disabled={
                                      realIndex === entries.length - 1 || isReordering
                                    }
                                    className="p-1.5 bg-white border border-slate-300 disabled:opacity-30 text-slate-600 rounded-md active:scale-95"
                                    title="Move down"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => saveEdit(entry.id)}
                                disabled={isReordering}
                                className="flex items-center gap-1 bg-emerald-600 disabled:opacity-50 text-white px-2.5 py-1.5 rounded-md text-xs font-semibold shadow-sm active:scale-95"
                                aria-label="Save"
                              >
                                <Check className="w-4 h-4" />
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="p-1.5 bg-white border border-slate-300 text-slate-600 rounded-md active:scale-95"
                                aria-label="Cancel"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div
                            onClick={() => startEdit(entry)}
                            className="min-w-0 flex-1 pt-0.5 text-sm text-slate-800 leading-snug break-words cursor-pointer"
                          >
                            {entry.items}
                          </div>

                          {/* Amount + tap-to-filter date pill + clearer month tag in All mo search */}
                          <div className="shrink-0 flex flex-col items-end gap-0.5">
                            <div
                              onClick={() => startEdit(entry)}
                              className="text-sm font-bold text-slate-900 tabular-nums cursor-pointer"
                            >
                              {entry.amount.toLocaleString()}
                            </div>
                            <div className="flex items-center gap-1">
                              {searchAllMonths && isSearching && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[9px] font-bold text-emerald-700 uppercase leading-none">
                                  {formatShortMonth(entry.month_key)}
                                </span>
                              )}
                              {formattedShortDate && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSearchQuery(formattedShortDate);
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-emerald-100 text-[10px] font-semibold text-slate-500 hover:text-emerald-700 leading-none transition"
                                  title="Tap to filter by this date"
                                >
                                  {formattedShortDate}
                                </button>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => startEdit(entry)}
                            className="shrink-0 p-1.5 text-slate-400 hover:text-slate-600"
                            aria-label="Edit"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteEntryWithUndo(entry, realIndex)}
                            className="shrink-0 p-1.5 text-slate-400 hover:text-rose-600"
                            aria-label="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>