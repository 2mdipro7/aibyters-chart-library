# Theme registry

Use `ThemeProvider` for light, dark, system or product-specific styling. Use `ThemeRegistry` when clients or workspaces need their own palettes. Pass an explicit theme ID to make the intended brand clear.

```tsx
import { ThemeRegistry, ThemeProvider } from '@aibyters/theme';
const registry = new ThemeRegistry(); // one per host or request
const base = registry.resolve('light');
registry.register({
  ...base,
  id: 'client-brand',
  name: 'Client brand',
  variables: { ...base.variables, '--vi-color-chart-0': '#045f54' },
}, { clientId: 'client-a', workspaceId: 'finance' });

<ThemeProvider registry={registry} themeId="client-brand"
  scope={{ clientId: 'client-a', workspaceId: 'finance' }}>
  <YourDashboard />
</ThemeProvider>
```

`resolve(id, scope)` selects workspace, then client, then global. `register` replaces the complete theme at that scope: spread a base preset to inherit all variables. `list(scope)` returns only themes resolvable for that scope. Unknown IDs throw. Tenant IDs must come from your authenticated host context, not untrusted model output. Each registry has its own entries; it does not provide authorization or persistent storage.

Resolved variables can also be inlined into exported SVGs or passed to engine adapters. Registration and resolution copy variable maps. Register before rendering; runtime registry mutation is not a reactive store, so trigger a host render after changes.

For compatibility, calling `resolve()` without an ID still selects the legacy `pn` starter preset. `ThemeProvider` defaults to `dark`. The example above selects its own registered theme explicitly.
