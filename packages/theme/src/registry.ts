import { lightThemeVars } from "./themes/light";
import { darkThemeVars } from "./themes/dark";
import { aibytersDarkThemeVars } from "./themes/aibyters-dark";

export interface ThemeScope { clientId?: string; workspaceId?: string }
export interface RegisteredTheme {
  id: string;
  name: string;
  colorScheme: "light" | "dark";
  variables: Readonly<Record<string, string>>;
  /** Provisional until replaced with an approved brand palette. */
  provisional?: boolean;
}

/** A configurable PN starter palette, not an assertion of official PN brand colours. */
export const pnTheme: RegisteredTheme = {
  id: "pn", name: "PN default (configurable starter)", colorScheme: "light", provisional: true,
  variables: { ...lightThemeVars, "--vi-color-chart-0": "#0f766e", "--vi-color-chart-1": "#2563eb", "--vi-color-chart-2": "#b45309", "--vi-color-chart-3": "#7c3aed", "--vi-color-accent-500": "#0f766e", "--vi-color-positive-main": "#0f766e", "--vi-color-critical-main": "#bb674e" },
};

function key(id: string, scope: ThemeScope): string {
  return JSON.stringify([scope.clientId ?? null, scope.workspaceId ?? null, id]);
}

/** Use one registry per host/request to keep tenant branding isolated. */
export class ThemeRegistry {
  private readonly entries = new Map<string, RegisteredTheme>();
  constructor() {
    this.register(pnTheme);
    this.register({ id: "light", name: "Light", colorScheme: "light", variables: lightThemeVars });
    this.register({ id: "dark", name: "Dark", colorScheme: "dark", variables: darkThemeVars });
    this.register({ id: "aibyters", name: "AI Byters", colorScheme: "dark", variables: aibytersDarkThemeVars });
  }
  register(theme: RegisteredTheme, scope: ThemeScope = {}): void {
    if (!theme.id.trim() || !theme.name.trim()) throw new Error("Theme id and name are required");
    for (const [name, value] of Object.entries(theme.variables)) {
      if (!/^--vi-[a-zA-Z0-9.-]+$/.test(name) || typeof value !== "string" || /[{};<>]/.test(value)) {
        throw new Error(`Invalid theme variable: ${name}`);
      }
    }
    this.entries.set(key(theme.id, scope), Object.freeze({ ...theme, variables: Object.freeze({ ...theme.variables }) }));
  }
  resolve(id = "pn", scope: ThemeScope = {}): RegisteredTheme {
    const scopes: ThemeScope[] = [scope];
    if (scope.workspaceId && scope.clientId) scopes.push({ clientId: scope.clientId });
    scopes.push({});
    for (const candidate of scopes) {
      const theme = this.entries.get(key(id, candidate));
      if (theme) return { ...theme, variables: { ...theme.variables } };
    }
    throw new Error(`Unknown theme: ${id}`);
  }
  list(scope: ThemeScope = {}): RegisteredTheme[] {
    const ids = new Set<string>();
    for (const entry of this.entries.values()) ids.add(entry.id);
    return [...ids].flatMap((id) => { try { return [this.resolve(id, scope)]; } catch { return []; } });
  }
}

export const defaultThemeRegistry = new ThemeRegistry();
