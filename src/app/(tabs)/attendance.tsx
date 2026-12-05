import React from 'react';

import { AttendanceSessionEditor } from '@/features/attendance/AttendanceSessionEditor';
import { todayIsoDate } from '@/utils/date';

export default function AttendanceTabScreen() {
  return <AttendanceSessionEditor initialDate={todayIsoDate()} allowDateSwitch showMosqueHeader />;
}
