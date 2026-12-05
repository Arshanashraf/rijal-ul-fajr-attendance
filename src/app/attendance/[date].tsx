import { useLocalSearchParams } from 'expo-router';
import React from 'react';

import { AttendanceSessionEditor } from '@/features/attendance/AttendanceSessionEditor';
import { isValidIsoDate, todayIsoDate } from '@/utils/date';

export default function SessionDateAttendanceScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const validDate = date && isValidIsoDate(date) ? date : todayIsoDate();

  return (
    <AttendanceSessionEditor
      initialDate={validDate}
      allowDateSwitch={false}
      showMosqueHeader={false}
    />
  );
}
