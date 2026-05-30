export const resolveTimestamp = (value: unknown): number => {
  if (value instanceof Date) {
    return value.getTime();
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY;
  }

  if (typeof value === 'bigint') {
    const asNumber = Number(value);
    return Number.isFinite(asNumber) ? asNumber : Number.NEGATIVE_INFINITY;
  }

  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
  }

  if (typeof value === 'object' && value !== null) {
    const timestamp = value as {
      toDate?: () => Date;
      toMillis?: () => unknown;
      microsSinceUnixEpoch?: bigint;
      __timestamp_micros_since_unix_epoch__?: bigint;
      seconds?: number;
      _seconds?: number;
      nanos?: number;
      _nanos?: number;
    };

    if (typeof timestamp.toDate === 'function') {
      return timestamp.toDate().getTime();
    }

    if (typeof timestamp.toMillis === 'function') {
      const rawMillis = timestamp.toMillis();
      const millis = typeof rawMillis === 'bigint' ? Number(rawMillis) : rawMillis;
      return typeof millis === 'number' && Number.isFinite(millis) ? millis : Number.NEGATIVE_INFINITY;
    }

    const micros =
      typeof timestamp.microsSinceUnixEpoch === 'bigint'
        ? timestamp.microsSinceUnixEpoch
        : typeof timestamp.__timestamp_micros_since_unix_epoch__ === 'bigint'
          ? timestamp.__timestamp_micros_since_unix_epoch__
          : null;

    if (micros !== null) {
      const millis = Number(micros / 1_000n);
      return Number.isFinite(millis) ? millis : Number.NEGATIVE_INFINITY;
    }

    const seconds =
      typeof timestamp.seconds === 'number'
        ? timestamp.seconds
        : typeof timestamp._seconds === 'number'
          ? timestamp._seconds
          : Number.NEGATIVE_INFINITY;

    if (!Number.isFinite(seconds)) {
      return Number.NEGATIVE_INFINITY;
    }

    const nanos =
      typeof timestamp.nanos === 'number'
        ? timestamp.nanos
        : typeof timestamp._nanos === 'number'
          ? timestamp._nanos
          : 0;

    return (seconds * 1_000) + (nanos / 1_000_000);
  }

  return Number.NEGATIVE_INFINITY;
};

export const formatTimestamp = (value: unknown): string => {
  const timestamp = resolveTimestamp(value);
  if (!Number.isFinite(timestamp)) {
    return '';
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(timestamp);
};
