import { Ionicons } from '@expo/vector-icons';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  parseISO,
  startOfMonth,
  subMonths,
} from 'date-fns';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { todayIsoDate } from '@/utils/date';

interface DatePickerModalProps {
  visible: boolean;
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (isoDate: string) => void;
  onClose: () => void;
  title?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function DatePickerModal({
  visible,
  selectedDate,
  onSelectDate,
  onClose,
  title = 'Select Date',
}: DatePickerModalProps) {
  const { colors } = useAppTheme();
  const [viewMonth, setViewMonth] = useState<Date>(() => parseISO(selectedDate));
  const today = todayIsoDate();

  const calendarCells = useMemo(() => {
    const start = startOfMonth(viewMonth);
    const end = endOfMonth(viewMonth);
    const leadingBlanks = getDay(start);
    const days = eachDayOfInterval({ start, end });
    const cells: (Date | null)[] = Array.from({ length: leadingBlanks }, () => null);
    cells.push(...days);
    return cells;
  }, [viewMonth]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <Pressable
              onPress={onClose}
              accessibilityLabel="Close date picker"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.monthBar}>
            <Pressable
              onPress={() => setViewMonth((m) => subMonths(m, 1))}
              accessibilityLabel="Previous month"
              style={[styles.navBtn, { backgroundColor: colors.surfaceElevated }]}
            >
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
            <Text style={[styles.monthLabel, { color: colors.text }]}>
              {format(viewMonth, 'MMMM yyyy')}
            </Text>
            <Pressable
              onPress={() => setViewMonth((m) => addMonths(m, 1))}
              accessibilityLabel="Next month"
              style={[styles.navBtn, { backgroundColor: colors.surfaceElevated }]}
            >
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((wd) => (
              <Text key={wd} style={[styles.weekday, { color: colors.textMuted }]}>
                {wd}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {calendarCells.map((day, idx) => {
              if (!day) {
                return <View key={`blank-${idx}`} style={styles.dayCell} />;
              }
              const iso = format(day, 'yyyy-MM-dd');
              const isSelected = iso === selectedDate;
              const isToday = iso === today;

              return (
                <Pressable
                  key={iso}
                  onPress={() => {
                    onSelectDate(iso);
                    onClose();
                  }}
                  style={[
                    styles.dayCell,
                    isSelected && { backgroundColor: colors.primary },
                    !isSelected && isToday && {
                      borderWidth: 1,
                      borderColor: colors.accent,
                      backgroundColor: colors.accentSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      {
                        color: isSelected
                          ? colors.onPrimary
                          : isToday
                            ? colors.accent
                            : colors.text,
                      },
                    ]}
                  >
                    {format(day, 'd')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.footerRow}>
            <AppButton
              title="Today"
              variant="secondary"
              style={styles.footerBtn}
              onPress={() => {
                setViewMonth(parseISO(today));
                onSelectDate(today);
                onClose();
              }}
            />
            <AppButton
              title="Cancel"
              variant="outline"
              style={styles.footerBtn}
              onPress={onClose}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  sheet: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  monthBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  navBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekday: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 40,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  dayText: {
    fontSize: 14,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  footerBtn: {
    flex: 1,
  },
});
