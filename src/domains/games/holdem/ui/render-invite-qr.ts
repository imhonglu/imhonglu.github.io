import { correction, generate } from "lean-qr";
import { toSvg } from "lean-qr/extras/svg";

/** 방 초대 링크와 화면 읽기 프로그램이 읽을 QR 코드 이름입니다. */
interface RenderInviteQrOptions {
  readonly url: string;
  readonly label: string;
}

/** 방 초대 QR 코드를 SVG로 만듭니다. 링크가 비었거나 생성에 실패하면 null을 반환합니다. */
export function renderInviteQr({ url, label }: RenderInviteQrOptions): SVGElement | null {
  const trimmed = url.trim();

  if (!trimmed) {
    return null;
  }

  try {
    // 화면 반사나 기울임에 대비해 약 15%의 오류를 복구하는 correction.M을 최소 등급으로 정합니다.
    // 152×152px에서 테두리를 뺀 150px에 모듈당 2px 이상을 확보하려면
    // 여백을 포함해 한 변이 73모듈인 버전 12가 상한입니다.
    // https://qr.davidje13.com/docs/
    const code = generate(trimmed, { minCorrectionLevel: correction.M, maxVersion: 12 });

    // 다크 모드에서도 모바일 카메라가 QR 코드를 인식하도록 라이트 모드의 --ink와
    // ISO/IEC 18004에서 정한 4모듈 너비의 흰색 여백을 고정합니다.
    // https://qr.davidje13.com/docs/#toSvg
    const svg = toSvg(code, document, {
      on: "#151923",
      off: "#ffffff",
      pad: 4,
      width: 152,
      height: 152,
    });

    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
    svg.setAttribute(
      "class",
      "holdem-invite-qr-svg block size-[9.5rem] max-w-full rounded-sm border border-line bg-white",
    );
    svg.dataset.testid = "holdem-invite-qr-svg";

    return svg;
  } catch {
    return null;
  }
}
