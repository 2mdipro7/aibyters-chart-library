import { describe, expect, it } from "vitest";
import { ThemeRegistry, pnTheme } from "../registry";

describe("ThemeRegistry", () => {
  it("resolves workspace then client then global without crossing clients", () => {
    const registry = new ThemeRegistry();
    registry.register({ ...pnTheme, name: "Client A", variables: { "--vi-color-chart-0": "#111111" } }, { clientId: "a" });
    registry.register({ ...pnTheme, name: "Workspace A", variables: { "--vi-color-chart-0": "#222222" } }, { clientId: "a", workspaceId: "one" });
    expect(registry.resolve("pn", { clientId: "a", workspaceId: "one" }).name).toBe("Workspace A");
    expect(registry.resolve("pn", { clientId: "a", workspaceId: "two" }).name).toBe("Client A");
    expect(registry.resolve("pn", { clientId: "b", workspaceId: "one" }).name).toBe(pnTheme.name);
    expect(registry.resolve().provisional).toBe(true);
  });
  it("copies registered and returned values to prevent mutation", () => {
    const registry = new ThemeRegistry(); const variables = { "--vi-color-chart-0": "red" };
    registry.register({ ...pnTheme, id: "tenant", variables }); variables["--vi-color-chart-0"] = "blue";
    const result = registry.resolve("tenant");
    (result.variables as Record<string, string>)["--vi-color-chart-0"] = "green";
    expect(registry.resolve("tenant").variables["--vi-color-chart-0"]).toBe("red");
    expect(() => registry.resolve("missing")).toThrow("Unknown theme");
  });
  it("rejects CSS declarations that escape variable boundaries", () => {
    expect(() => new ThemeRegistry().register({ ...pnTheme, variables: { "--vi-color-chart-0": "red;}body{display:none" } })).toThrow("Invalid theme");
  });
});
