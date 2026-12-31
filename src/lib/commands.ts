/** 从命令前缀识别包管理器；无法识别时返回空字符串 */
const PM_ALIASES: Record<string, string> = {
  winget: 'winget',
  scoop: 'scoop',
  choco: 'choco',
  apt: 'apt',
  'apt-get': 'apt',
  dnf: 'dnf',
  yum: 'yum',
  pacman: 'pacman',
  zypper: 'zypper',
  apk: 'apk',
  brew: 'brew',
  port: 'macports',
  nix: 'nix',
  'nix-env': 'nix',
  flatpak: 'flatpak',
  snap: 'snap',
  pip: 'pip',
  pipx: 'pipx',
  npm: 'npm',
  pnpm: 'pnpm',
  yarn: 'yarn',
  bun: 'bun',
  cargo: 'cargo',
};

const PM_LABELS: Record<string, string> = {
  winget: 'winget',
  scoop: 'scoop',
  choco: 'Chocolatey',
  apt: 'apt',
  dnf: 'dnf',
  yum: 'yum',
  pacman: 'pacman',
  zypper: 'zypper',
  apk: 'apk',
  brew: 'Homebrew',
  macports: 'MacPorts',
  nix: 'Nix',
  flatpak: 'Flatpak',
  snap: 'snap',
  pip: 'pip',
  pipx: 'pipx',
  npm: 'npm',
  pnpm: 'pnpm',
  yarn: 'yarn',
  bun: 'bun',
  cargo: 'Cargo',
};

export function detectPackageManager(run: string): string {
  const match = run.trim().match(/^(?:sudo(?:\s+-\S+)*\s+)?([A-Za-z][\w.-]*)/);
  const token = match?.[1]?.toLowerCase() ?? '';
  return PM_ALIASES[token] ?? '';
}

/** 显式配置的 pm 优先，否则从命令前缀识别 */
export function resolvePackageManager(cmd: { run: string; pm?: string }): string {
  const explicit = cmd.pm?.trim().toLowerCase() ?? '';
  return explicit || detectPackageManager(cmd.run);
}

export function packageManagerLabel(pm: string): string {
  if (!pm) return '';
  return PM_LABELS[pm] ?? pm;
}
