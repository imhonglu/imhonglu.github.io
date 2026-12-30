import { describe, expect, it } from "vitest";

import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { getLegalActions } from "../engine/get-legal-actions.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { GuestSessionSnapshot } from "../net/guest-match-session.ts";
import type { HostSessionSnapshot } from "../net/host-match-session.ts";
import type { LobbySeatInfo, LobbySnapshot, P2pNoticeCode } from "../types/p2p-protocol.ts";
import { describeRoomScreen } from "./describe-room-screen.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";

const labels = getHoldemLabels("ko").p2p;
const roomCode = "ABC123";
const inviteUrl = "https://example.com/holdem?room=ABC123";
const hostSeat: LobbySeatInfo = { id: "A", name: "Alice", kind: "human", isHost: true };
const guestSeat: LobbySeatInfo = { id: "B", name: "Bob", kind: "human", isHost: false };
const bot: LobbySeatInfo = { id: "C", name: "Bot", kind: "bot", isHost: false };
const lobby: LobbySnapshot = {
  roomCode,
  hostPeerId: "A",
  status: "waiting",
  maxSeats: 3,
  seats: [hostSeat, guestSeat],
};
const host: HostSessionSnapshot = {
  roomCode,
  selfPeerId: "A",
  lobby,
  view: null,
  legalActions: null,
  statusMessage: null,
  tableStatus: null,
  error: null,
};
const guest: GuestSessionSnapshot = {
  ...host,
  selfPeerId: "B",
  connectionState: "connected",
  hostPeerId: "A",
  notice: null,
};
const match = createMatch(lobby.seats, undefined, () => 0.5);
const folded = applyAction(match, { type: "fold" });
const playing: LobbySnapshot = { ...lobby, status: "playing" };
const liveGuest: GuestSessionSnapshot = {
  ...guest,
  lobby: playing,
  view: projectTableView(match, "B"),
  legalActions: getLegalActions(match, "B"),
};
const settled = projectTableView(folded, "B");

describe("describeRoomScreen", () => {
  it.each([
    ["room-full", labels.roomFull],
    ["match-in-progress", labels.matchInProgress],
    ["host-closed", labels.hostDisconnected],
  ] satisfies [P2pNoticeCode, string][])(
    "ends a rejected guest session for %s",
    (code, message) => {
      expect(
        describeRoomScreen(
          {
            ...guest,
            connectionState: "rejected",
            notice: { code, message: "internal" },
          },
          labels,
          inviteUrl,
        ),
      ).toEqual({ kind: "ended", reason: "rejected", message });
    },
  );

  it("prioritizes a host disconnect over a previous table and transport warning", () => {
    expect(
      describeRoomScreen(
        {
          ...liveGuest,
          connectionState: "host-disconnected",
          error: { code: "relay-failed", message: "internal" },
        },
        labels,
        inviteUrl,
      ),
    ).toEqual({ kind: "ended", reason: "host-disconnected", message: labels.hostDisconnected });
  });

  it("keeps the invite and empty seat controls while searching for a host", () => {
    expect(
      describeRoomScreen(
        {
          ...guest,
          connectionState: "connecting",
          hostPeerId: null,
          lobby: null,
        },
        labels,
        inviteUrl,
      ),
    ).toEqual({
      kind: "lobby",
      lobby: {
        roomCode,
        inviteUrl,
        selfPeerId: "B",
        isHost: false,
        seats: [],
        canAddBot: true,
        canRemoveBot: false,
        canStartMatch: false,
        status: labels.searchingHost,
        alert: "",
      },
    });
  });

  it("asks a lone host for more players and shows the localized warning", () => {
    expect(
      describeRoomScreen(
        {
          ...host,
          lobby: { ...lobby, seats: [hostSeat] },
          error: { code: "peer-connect-failed", message: "internal" },
        },
        labels,
        inviteUrl,
      ),
    ).toEqual({
      kind: "lobby",
      lobby: {
        roomCode,
        inviteUrl,
        selfPeerId: "A",
        isHost: true,
        seats: [hostSeat],
        canAddBot: true,
        canRemoveBot: false,
        canStartMatch: false,
        status: labels.needMorePlayers,
        alert: labels.peerConnectWarning,
      },
    });
  });

  it("lets the host start with two players and remove a bot when full", () => {
    expect(describeRoomScreen(host, labels, inviteUrl)).toMatchObject({
      kind: "lobby",
      lobby: {
        isHost: true,
        canAddBot: true,
        canRemoveBot: false,
        canStartMatch: true,
        status: "",
      },
    });
    const seats = [hostSeat, bot, guestSeat];
    expect(
      describeRoomScreen({ ...host, lobby: { ...lobby, seats } }, labels, inviteUrl),
    ).toMatchObject({
      kind: "lobby",
      lobby: { seats, canAddBot: false, canRemoveBot: true, canStartMatch: true, status: "" },
    });
  });

  it.each([{ view: null }, { legalActions: null }])(
    "waits for the host with incomplete table data %o",
    (missing) => {
      expect(describeRoomScreen({ ...liveGuest, ...missing }, labels, inviteUrl)).toEqual({
        kind: "lobby",
        lobby: {
          roomCode,
          inviteUrl,
          selfPeerId: "B",
          isHost: false,
          seats: lobby.seats,
          canAddBot: true,
          canRemoveBot: false,
          canStartMatch: true,
          status: labels.waitingForHost,
          alert: "",
        },
      });
    },
  );

  it("shows the guest table without host controls or a premature waiting message", () => {
    expect(describeRoomScreen(liveGuest, labels, inviteUrl)).toEqual({
      kind: "live",
      bar: { roomCode, isHost: false, notice: "" },
      view: liveGuest.view,
      legalActions: liveGuest.legalActions,
      options: {
        isSoloControlsVisible: false,
        canAdvanceHand: false,
        canStartNewMatch: false,
        canRematch: false,
        canReturnToLobby: false,
        waitingMessage: null,
        statusMessage: null,
      },
    });
  });

  it.each([
    ["peer-connect-failed", labels.peerConnectWarning],
    ["relay-failed", labels.relayWarning],
    ["send-failed", labels.sendWarning],
    ["unknown", labels.connectFailed],
  ])("maps %s to a warning without leaking transport details", (code, warning) => {
    expect(
      describeRoomScreen(
        {
          ...liveGuest,
          error: { code, message: "internal" },
        },
        labels,
        inviteUrl,
      ),
    ).toMatchObject({ kind: "live", bar: { notice: warning } });
  });

  it.each([
    ["ko", "Bob님이 테이블을 떠났습니다."],
    ["en", "Bob left the table."],
  ])("prioritizes the localized seat departure in %s over the host message", (locale, message) => {
    const screen = describeRoomScreen(
      {
        ...liveGuest,
        tableStatus: { code: "seat-left", seatName: "Bob" },
        statusMessage: "Bob wins",
      },
      getHoldemLabels(locale).p2p,
      inviteUrl,
    );

    expect(screen).toMatchObject({ kind: "live", options: { statusMessage: message } });
  });

  it("orders live notices and falls back to the legacy host message", () => {
    expect(
      describeRoomScreen(
        {
          ...liveGuest,
          view: settled,
          legalActions: getLegalActions(folded, "B"),
          notice: { code: "not-your-turn", message: "internal" },
          error: { code: "send-failed", message: "internal" },
          statusMessage: "Bob wins",
        },
        labels,
        inviteUrl,
      ),
    ).toMatchObject({
      kind: "live",
      bar: {
        notice: `${labels.notYourTurnNotice} ${labels.sendWarning} ${labels.waitingForNextHand}`,
      },
      options: {
        waitingMessage: labels.waitingForNextHand,
        statusMessage: "Bob wins",
        canRematch: false,
      },
    });
  });

  it("combines an illegal action notice with the guest's rematch wait in the selected language", () => {
    const en = getHoldemLabels("en").p2p;
    expect(
      describeRoomScreen(
        {
          ...liveGuest,
          view: { ...settled, matchWinnerId: "B" },
          legalActions: getLegalActions(folded, "B"),
          notice: { code: "illegal-action", message: "internal" },
        },
        en,
        inviteUrl,
      ),
    ).toMatchObject({
      kind: "live",
      bar: { notice: `${en.actionRejectedNotice} ${en.waitingForRematch}` },
      options: { waitingMessage: en.waitingForRematch, canRematch: false },
    });
  });

  it.each([
    { seats: [hostSeat, guestSeat], canRematch: true },
    { seats: [hostSeat], canRematch: false },
  ])(
    "gives only the host hand and lobby controls with canRematch=$canRematch",
    ({ seats, canRematch }) => {
      const view = projectTableView(folded, "A");
      const legalActions = getLegalActions(folded, "A");
      expect(
        describeRoomScreen(
          {
            ...host,
            lobby: { ...playing, seats },
            view,
            legalActions,
          },
          labels,
          inviteUrl,
        ),
      ).toEqual({
        kind: "live",
        bar: { roomCode, isHost: true, notice: "" },
        view,
        legalActions,
        options: {
          isSoloControlsVisible: false,
          canAdvanceHand: true,
          canStartNewMatch: false,
          canRematch,
          canReturnToLobby: true,
          waitingMessage: null,
          statusMessage: null,
        },
      });
    },
  );
});
