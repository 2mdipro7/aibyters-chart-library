// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChartFrame } from "../ChartFrame";

describe("print typography", () => {
  it("keeps the plot context and legend on the same explicit print font size", () => {
    const html = renderToStaticMarkup(
      <ChartFrame fontSize={20} series={[{ key: "value", label: "Source value", color: "#204E43" }]}>
        {context => <span data-axis-font={context.settings.fontSize}>Chart axis</span>}
      </ChartFrame>,
    );
    expect(html).toContain('data-axis-font="20"');
    expect(html).toContain("font-size:20px");
  });

  it("uses responsive typography when an invalid override is provided", () => {
    const html = renderToStaticMarkup(
      <ChartFrame fontSize={Number.NaN}>{context => <span>{context.settings.fontSize}</span>}</ChartFrame>,
    );
    expect(html).toContain("<span>10</span>");
  });
});
