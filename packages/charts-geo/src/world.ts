/**
 * World outline (Natural Earth 1:110m, via world-atlas, ISC licence), bundled so maps render
 * on offline sites and under strict content-security policies. No runtime network request.
 */
import countries from "world-atlas/countries-110m.json";

export const worldGeography = countries as unknown as Record<string, unknown>;
