import { APP_ICON_PATHS, type AppIconName } from "../../../../catalog/app-icon-paths.ts";

/** 홀덤 버튼의 글자색을 따르는 장식용 SVG 아이콘을 만듭니다. */
export function createHoldemIcon(name: AppIconName, size: 16 | 20 = 16): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");

  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", APP_ICON_PATHS[name]);
  svg.append(path);

  return svg;
}
