interface AuthLoginError {
  message?: string;
  status?: number;
}

const SERVICE_LIMIT_MESSAGE =
  /\b(?:credit|credits|quota|billing|payment required|plan limit|usage limit|insufficient (?:funds|quota))\b/i;

export const isAuthServiceLimitError = (error: AuthLoginError): boolean =>
  error.status === 402 ||
  SERVICE_LIMIT_MESSAGE.test((error.message || '').replace(/[_-]/g, ' '));
