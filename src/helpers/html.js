// src/helpers/html.js

/**
 * Stripless html template literal tag for Cloudflare Workers.
 * Unlocks Neovim formatting and cleanly flattens map loops without escaping.
 */
export const html = (strings, ...values) =>
  strings.reduce((result, string, i) => {
    let value = values[i] ?? '';

    if (Array.isArray(value)) {
      value = value.join('');
    }

    return result + string + value;
  }, '');
