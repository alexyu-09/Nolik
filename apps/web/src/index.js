export function buildWebHealthSnapshot(service, status) {
  return {
    service,
    status,
    checkedAt: new Date(0).toISOString()
  };
}
