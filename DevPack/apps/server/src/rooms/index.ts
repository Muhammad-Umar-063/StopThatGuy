import { randomBytes } from "node:crypto";
import { createEndpoint, defineRoom, matchMaker } from "@colyseus/core";
import { DEFAULT_TUNING, PROTOCOL_VERSION, type GameTuning, type WorldData, parseClientCommand } from "@stopthatguy/shared";
import { RoomFailure, readCreateOptions, readJoinOptions } from "../validation/room-options.js";
import { createGameRoom } from "./game-room.js";
import { RoomDirectory } from "./room-directory.js";
import { readRoomRequest } from "../validation/room-request.js";

/** Shared validation for the private HTTP session operations. */
function readSessionProof(raw: unknown, withVersions: boolean) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new RoomFailure("invalidRequest");
  const body = raw as Record<string, unknown>;
  const expectedKeys = withVersions ? "proof,roomCode,sessionId,versions" : "proof,roomCode,sessionId";
  if (Object.keys(body).sort().join(",") !== expectedKeys
    || typeof body.proof !== "string" || !/^[a-f0-9]{64}$/.test(body.proof)
    || typeof body.sessionId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(body.sessionId)
    || typeof body.roomCode !== "string" || !/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/.test(body.roomCode)) {
    throw new RoomFailure("invalidRequest");
  }
  return { proof: body.proof, sessionId: body.sessionId, roomCode: body.roomCode, versions: body.versions };
}

/** Compose once per server, with trusted versioned world data. No fixtures in production. */
export function createRoomLifecycle(options: { world: WorldData; tuning?: GameTuning; seedSource?: () => number }) {
  // Capture immutable server configuration; callers cannot change versions/rules after registration.
  const world = structuredClone(options.world);
  const tuning = structuredClone(options.tuning ?? DEFAULT_TUNING);
  const versions = { protocolVersion: PROTOCOL_VERSION, worldVersion: world.worldVersion, configVersion: tuning.configVersion };
  const directory = new RoomDirectory();
  const GameRoom = createGameRoom(world, tuning, directory, options.seedSource);
  const roomName = "chase";

  const endpoints = {
    resumeRoom: createEndpoint("/rooms/resume", { method: "POST", disableBody: true, requireRequest: true }, async (ctx) => {
      ctx.setHeader("Cache-Control", "no-store");
      try {
        const body = readSessionProof(await readRoomRequest(ctx.request), true);
        const command = parseClientCommand({ type: "resume", versions: body.versions });
        if (!command.ok || command.value.type !== "resume") throw new RoomFailure("invalidRequest");
        const room = directory.get(body.roomCode) as InstanceType<typeof GameRoom>;
        const listing = await matchMaker.driver.findOne({ roomId: room.roomId });
        if (!listing) throw new RoomFailure("roomExpired", 404);
        const token = room.authorizeRecovery(body.sessionId, body.proof, command.value.versions);
        return ctx.json({ roomCode: body.roomCode, reservation: {
          name: listing.name, roomId: listing.roomId, processId: listing.processId,
          publicAddress: listing.publicAddress, sessionId: body.sessionId, reconnectionToken: token,
        } });
      } catch (error) {
        if (!(error instanceof RoomFailure)) throw error;
        return ctx.json({ code: error.roomCode, message: error.message }, { status: error.status });
      }
    }),
    leaveRoom: createEndpoint("/rooms/leave", { method: "POST", disableBody: true, requireRequest: true }, async (ctx) => {
      ctx.setHeader("Cache-Control", "no-store");
      try {
        const { roomCode, sessionId, proof } = readSessionProof(await readRoomRequest(ctx.request), false);
        const room = directory.get(roomCode) as InstanceType<typeof GameRoom>;
        room.leaveWithProof(sessionId, proof);
        return ctx.json({ left: true });
      } catch (error) {
        if (!(error instanceof RoomFailure)) throw error;
        return ctx.json({ code: error.roomCode, message: error.message }, { status: error.status });
      }
    }),
    createRoom: createEndpoint("/rooms/create", { method: "POST", disableBody: true, requireRequest: true }, async (ctx) => {
      ctx.setHeader("Cache-Control", "no-store");
      try {
        const request = readCreateOptions(await readRoomRequest(ctx.request), versions);
        const listing = await matchMaker.createRoom(roomName, request);
        const room = matchMaker.getLocalRoomById(listing.roomId) as InstanceType<typeof GameRoom>;
        const roomCode = room.roomCode;
        const resumeProof = randomBytes(32).toString("hex");
        const reservation = await matchMaker.reserveSeatFor(listing, { nickname: request.nickname, versions: request.versions, roomCode }, { resumeProof });
        return ctx.json({ reservation, roomCode, resumeProof });
      } catch (error) {
        if (!(error instanceof RoomFailure)) throw error;
        return ctx.json({ code: error.roomCode, message: error.message }, {
          status: error.status, headers: error.status === 413 ? { Connection: "close" } : {},
        });
      }
    }),
    joinRoom: createEndpoint("/rooms/join", { method: "POST", disableBody: true, requireRequest: true }, async (ctx) => {
      ctx.setHeader("Cache-Control", "no-store");
      try {
        const request = readJoinOptions(await readRoomRequest(ctx.request), versions);
        const room = directory.get(request.roomCode);
        room.assertJoinable();
        const listing = await matchMaker.driver.findOne({ roomId: room.roomId });
        if (!listing) throw new RoomFailure("roomExpired", 404);
        // Recheck after the await; capacity is then atomically claimed by Colyseus.
        directory.get(request.roomCode).assertJoinable();
        try {
          const resumeProof = randomBytes(32).toString("hex");
          const reservation = await matchMaker.reserveSeatFor(listing, request, { resumeProof });
          return ctx.json({ reservation, roomCode: request.roomCode, resumeProof });
        } catch (error) {
          directory.get(request.roomCode).assertJoinable();
          throw error;
        }
      } catch (error) {
        if (!(error instanceof RoomFailure)) throw error;
        return ctx.json({ code: error.roomCode, message: error.message }, {
          status: error.status, headers: error.status === 413 ? { Connection: "close" } : {},
        });
      }
    }),
  };

  return { rooms: { [roomName]: defineRoom(GameRoom) }, endpoints };
}
