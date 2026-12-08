export type RequestBusinessBrand = 'auriic' | 'aurrum';

export const resolveRequestBusinessBrand = (
  request?: { crm_brand?: string | null; request_source?: string | null } | null,
  candidate?: { crm_brand?: string | null } | null
): RequestBusinessBrand => {
  const explicit = (request?.crm_brand || request?.request_source || '').toString().trim().toLowerCase();
  if (explicit === 'aurrum' || explicit === 'aurrum_careers' || explicit === 'aurrum careers') {
    return 'aurrum';
  }
  if (explicit === 'auriic') {
    return 'auriic';
  }
  // Legacy fallback only for pre-existing records lacking crm_brand/request_source on the request doc:
  // Uses the candidate's originating CRM system (never user/recruiter role).
  if (candidate?.crm_brand === 'aurrum') {
    return 'aurrum';
  }
  return 'auriic';
};

export const getRequestBusinessLabel = (
  request?: { crm_brand?: string | null; request_source?: string | null } | null,
  candidate?: { crm_brand?: string | null } | null
): 'Auriic Request' | 'Aurrum Careers Request' => {
  return resolveRequestBusinessBrand(request, candidate) === 'aurrum'
    ? 'Aurrum Careers Request'
    : 'Auriic Request';
};
