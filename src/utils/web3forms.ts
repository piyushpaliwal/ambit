export const DEFAULT_WEB3FORMS_KEYS = {
  seo: '32f13426-0cbc-45ea-98fd-b6ab7a593d43',
  alex: '6a8f8df2-b37d-4a33-94d9-2131da605ccf',
  nishant: '393035a6-1d5a-44b0-9df3-d97b614ca691',
} as const;

export const PRIMARY_WEB3FORMS_KEY =
  (import.meta.env.PUBLIC_WEB3FORMS_ACCESS_KEY_SEO ?? '').trim() ||
  (import.meta.env.PUBLIC_WEB3FORMS_ACCESS_KEY ?? '').trim() ||
  DEFAULT_WEB3FORMS_KEYS.seo;

const RAW_ENV_KEYS = [
  (import.meta.env.PUBLIC_WEB3FORMS_ACCESS_KEY_SEO ?? '').trim() || DEFAULT_WEB3FORMS_KEYS.seo,
  (import.meta.env.PUBLIC_WEB3FORMS_ACCESS_KEY_ALEX ?? '').trim() || DEFAULT_WEB3FORMS_KEYS.alex,
  (import.meta.env.PUBLIC_WEB3FORMS_ACCESS_KEY_NISHANT ?? '').trim() || DEFAULT_WEB3FORMS_KEYS.nishant,
  import.meta.env.PUBLIC_WEB3FORMS_ACCESS_KEY,
  ...(import.meta.env.PUBLIC_WEB3FORMS_ACCESS_KEYS ?? '').split(/[\s,;]+/),
];

/**
 * Returns the deduplicated list of configured Web3Forms access keys.
 */
export function getWeb3FormsAccessKeys(): string[] {
  const keys = new Set<string>();
  for (const raw of RAW_ENV_KEYS) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed && !trimmed.startsWith('#')) {
      keys.add(trimmed);
    }
  }
  return Array.from(keys);
}

/**
 * Submits an HTML form to Web3Forms for every configured recipient access key.
 */
export async function submitWeb3Forms(
  form: HTMLFormElement,
  extraFields?: Record<string, string>
): Promise<void> {
  // Capture FormData synchronously before any loading state disables inputs.
  const baseData = new FormData(form);
  if (!baseData.has('from_name')) {
    baseData.set('from_name', 'Ambit Website');
  }
  if (extraFields) {
    for (const [key, value] of Object.entries(extraFields)) {
      baseData.set(key, value);
    }
  }

  const configuredKeys = getWeb3FormsAccessKeys();
  const fallbackKey = String(baseData.get('access_key') || form.dataset.accessKey || '').trim();
  const accessKeys = configuredKeys.length > 0 ? configuredKeys : fallbackKey ? [fallbackKey] : [];

  if (accessKeys.length === 0) {
    throw new Error('No Web3Forms access keys configured.');
  }

  const results = await Promise.allSettled(
    accessKeys.map(async (accessKey) => {
      const payload = new FormData();
      baseData.forEach((value, key) => {
        if (key !== 'access_key') {
          payload.append(key, value);
        }
      });
      payload.set('access_key', accessKey);

      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        body: payload,
      });

      const body = await response.json().catch(() => null);
      if (!response.ok || (body && body.success === false)) {
        throw new Error(body?.message || `Web3Forms request failed (${response.status})`);
      }
      return body;
    })
  );

  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('Web3Forms submission failed for recipient key:', result.reason);
    }
  }

  const anySucceeded = results.some((result) => result.status === 'fulfilled');
  if (!anySucceeded) {
    const firstError = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected'
    );
    throw firstError?.reason ?? new Error('All Web3Forms submissions failed.');
  }
}

declare global {
  interface Window {
    submitWeb3Forms: typeof submitWeb3Forms;
  }
}
