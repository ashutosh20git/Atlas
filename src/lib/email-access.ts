export function emailAccess(email: string, domainList: string | undefined, addressList: string | undefined) {
  const domains = (domainList || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
  const addresses = (addressList || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
  const normalized = email.trim().toLowerCase();
  return {
    configured: domains.length > 0 || addresses.length > 0,
    allowed: addresses.includes(normalized) || domains.includes(normalized.split('@')[1] || ''),
    domains,
  };
}
