import vesper from 'shiki/themes/vesper.mjs';

const PARAM_COLOR = '#8FBFAA';

export const codeTheme = {
  ...vesper,
  name: 'vesper-warm',
  colors: {
    ...vesper.colors,
    'editor.background': '#2b241e',
  },
  tokenColors: (vesper.tokenColors ?? []).map((rule) => {
    const settings = rule.settings as { foreground?: string } | undefined;
    if (settings?.foreground?.toLowerCase() !== '#99ffe4') return rule;
    return {
      ...rule,
      settings: {
        ...settings,
        foreground: PARAM_COLOR,
      },
    };
  }),
};
