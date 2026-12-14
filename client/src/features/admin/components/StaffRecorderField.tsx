import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Plus, Trash2, UserCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../../components/Auth';
import { adminApi } from '../../../lib/portal-api';

const LAST_STAFF_STORAGE_KEY = 'fc_expense_last_staff';

export function getInitialStaffName(fallback = ''): string {
  try {
    return localStorage.getItem(LAST_STAFF_STORAGE_KEY) || fallback;
  } catch {
    return fallback;
  }
}

export function saveStaffToHistory(name: string) {
  const clean = name.trim();
  if (!clean) return;
  try {
    localStorage.setItem(LAST_STAFF_STORAGE_KEY, clean);
  } catch {
    // ignore storage errors
  }
}

interface StaffRecorderFieldProps {
  value: string;
  onChange: (val: string) => void;
  extraSuggestions?: string[];
  label?: string;
  required?: boolean;
}

export function StaffRecorderField({
  value,
  onChange,
  label = 'سُجّل بواسطة (اسم السكرتيرة / المسؤول):',
  required = true,
}: StaffRecorderFieldProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [managing, setManaging] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [manageError, setManageError] = useState('');

  const staffQuery = useQuery({
    queryKey: ['admin', 'staff-names'],
    queryFn: adminApi.staffNames,
    staleTime: 30_000,
  });

  const savedStaffNames = staffQuery.data?.staffNames || [];

  const saveMutation = useMutation({
    mutationFn: adminApi.saveStaffNames,
    onSuccess: (res) => {
      queryClient.setQueryData(['admin', 'staff-names'], res);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'staff-names'] });
      setManageError('');
    },
    onError: (err: Error) => {
      setManageError(err.message || 'تعذر حفظ قائمة الأسماء.');
    },
  });

  useEffect(() => {
    if (!value.trim()) {
      const initial = getInitialStaffName(savedStaffNames[0] || user?.name || '');
      if (initial) onChange(initial);
    }
  }, [savedStaffNames.length]);

  const handleAddName = () => {
    const clean = newName.trim();
    if (clean.length < 2) {
      setManageError('يرجى كتابة اسم من حرفين على الأقل.');
      return;
    }
    if (savedStaffNames.includes(clean)) {
      setManageError('هذا الاسم موجود بالفعل في القائمة.');
      return;
    }
    setManageError('');
    const nextList = [...savedStaffNames, clean];
    saveMutation.mutate(nextList, {
      onSuccess: () => {
        setNewName('');
        onChange(clean);
        saveStaffToHistory(clean);
      },
    });
  };

  const handleSaveEdit = (idx: number) => {
    const clean = editingValue.trim();
    if (clean.length < 2) {
      setManageError('يرجى كتابة اسم من حرفين على الأقل.');
      return;
    }
    const oldName = savedStaffNames[idx];
    if (savedStaffNames.some((n, i) => i !== idx && n === clean)) {
      setManageError('يوجد اسم آخر بنفس الصيغة في القائمة.');
      return;
    }
    setManageError('');
    const nextList = savedStaffNames.map((n, i) => (i === idx ? clean : n));
    saveMutation.mutate(nextList, {
      onSuccess: () => {
        setEditingIndex(null);
        setEditingValue('');
        if (value.trim() === oldName) {
          onChange(clean);
          saveStaffToHistory(clean);
        }
      },
    });
  };

  const handleDeleteName = (idx: number) => {
    const removed = savedStaffNames[idx];
    const nextList = savedStaffNames.filter((_, i) => i !== idx);
    setManageError('');
    saveMutation.mutate(nextList, {
      onSuccess: () => {
        if (editingIndex === idx) {
          setEditingIndex(null);
          setEditingValue('');
        }
        if (value.trim() === removed) {
          const fallback = nextList[0] || user?.name || '';
          onChange(fallback);
          saveStaffToHistory(fallback);
        }
      },
    });
  };

  const displayChips =
    savedStaffNames.length > 0 ? savedStaffNames : user?.name?.trim() ? [user.name.trim()] : [];

  return (
    <div className="exp-staff-box">
      <div className="exp-staff-head">
        <span
          className="exp-section-mini-label"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
        >
          <UserCheck size={14} />
          {label}
        </span>

        <button
          type="button"
          className={`exp-staff-manage-btn ${managing ? 'is-open' : ''}`}
          onClick={() => {
            setManaging((prev) => !prev);
            setEditingIndex(null);
            setManageError('');
          }}
          title="إضافة أو تعديل أو حذف أسماء السكرتارية المعتمدة"
        >
          {managing ? (
            <>
              <X size={12} />
              <span>إغلاق التعديل</span>
            </>
          ) : (
            <>
              <Pencil size={12} />
              <span>إدارة الأسماء</span>
            </>
          )}
        </button>
      </div>

      {/* Approved Staff Chips (Strict curated list, never auto-bloated by typing) */}
      {!managing && (
        <div className="exp-staff-chips-row">
          {displayChips.length > 0 ? (
            <div className="exp-staff-chips">
              {displayChips.map((nameOption) => (
                <button
                  key={nameOption}
                  type="button"
                  className={`exp-staff-chip ${value.trim() === nameOption ? 'is-active' : ''}`}
                  onClick={() => {
                    onChange(nameOption);
                    saveStaffToHistory(nameOption);
                  }}
                >
                  {nameOption}
                </button>
              ))}
            </div>
          ) : (
            <span className="exp-staff-empty-hint">
              لا توجد أسماء مضافة بعد — اضغطي «إدارة الأسماء» لإضافة أسماء السكرتارية.
            </span>
          )}
        </div>
      )}

      {/* Inline Manage Staff Panel */}
      {managing && (
        <div className="exp-staff-manager-panel">
          <div className="exp-staff-add-row">
            <input
              type="text"
              className="exp-staff-input"
              maxLength={60}
              placeholder="اكتبي اسم السكرتيرة لإضافته (مثلاً: سارة)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddName();
                }
              }}
            />
            <button
              type="button"
              className="exp-staff-add-btn"
              onClick={handleAddName}
              disabled={saveMutation.isPending}
            >
              <Plus size={14} />
              <span>إضافة</span>
            </button>
          </div>

          {manageError && <div className="exp-staff-manage-err">{manageError}</div>}

          {savedStaffNames.length === 0 ? (
            <div className="exp-staff-empty-hint">
              القائمة فارغة حاليًا. أضيفي اسمين أو أكثر (مثلاً: سارة، ندى) ليظهروا كأزرار ثابتة.
            </div>
          ) : (
            <div className="exp-staff-manage-list">
              {savedStaffNames.map((nameItem, idx) => (
                <div key={`${nameItem}-${idx}`} className="exp-staff-manage-item">
                  {editingIndex === idx ? (
                    <>
                      <input
                        type="text"
                        className="exp-staff-inline-edit-input"
                        maxLength={60}
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveEdit(idx);
                          } else if (e.key === 'Escape') {
                            setEditingIndex(null);
                          }
                        }}
                      />
                      <div className="exp-staff-item-actions">
                        <button
                          type="button"
                          className="exp-staff-icon-btn is-save"
                          title="حفظ التعديل"
                          disabled={saveMutation.isPending}
                          onClick={() => handleSaveEdit(idx)}
                        >
                          <Check size={14} />
                        </button>
                        <button
                          type="button"
                          className="exp-staff-icon-btn"
                          title="إلغاء"
                          onClick={() => setEditingIndex(null)}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="exp-staff-manage-name">{nameItem}</span>
                      <div className="exp-staff-item-actions">
                        <button
                          type="button"
                          className="exp-staff-icon-btn"
                          title="تعديل الاسم"
                          disabled={saveMutation.isPending}
                          onClick={() => {
                            setEditingIndex(idx);
                            setEditingValue(nameItem);
                            setManageError('');
                          }}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="exp-staff-icon-btn is-del"
                          title="حذف الاسم"
                          disabled={saveMutation.isPending}
                          onClick={() => handleDeleteName(idx)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selected / Manual input field */}
      <input
        type="text"
        className="exp-staff-input"
        maxLength={60}
        placeholder="اختاري من الأسماء أعلاه أو اكتبي الاسم هنا..."
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
      />
    </div>
  );
}
