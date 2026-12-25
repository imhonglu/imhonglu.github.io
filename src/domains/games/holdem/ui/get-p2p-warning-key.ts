/** 전송 오류 코드에 맞는 경고 문구 키를 반환하며, 알 수 없는 값에는 `connectFailed`를 사용합니다. */
export function getP2pWarningKey(code: unknown) {
  switch (code) {
    case "peer-connect-failed":
      return "peerConnectWarning";
    case "relay-failed":
      return "relayWarning";
    case "send-failed":
      return "sendWarning";
    default:
      return "connectFailed";
  }
}
