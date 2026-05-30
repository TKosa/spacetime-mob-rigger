let captureCount = 0;

export function captureKeyboard(): void {
  captureCount++;
}

export function releaseKeyboard(): void {
  if (captureCount > 0) captureCount--;
}

export function isKeyboardCaptured(): boolean {
  return captureCount > 0;
}
