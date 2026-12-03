export function formatUsd(cents) {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}
