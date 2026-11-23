# Vehicle authority

The existing Simulation API is the sole public boundary. Contextual `interact` edge actions choose the nearest eligible source (stable ID tie break); players are processed in join order. Clients submit no vehicle target, ownership or seat. Existing `LegalActions.interact`, `VehicleRecord`, `PlayerRecord`, borrow-point records and mounted/dismounted/liftBoarded/liftExited events carry the outcome.

The tick moves grounded riders, synchronizes their vehicles, advances authored lifts, resolves exchanges/claims, records actual capture displacement, then resolves capture and match termination. A press starts a brief server-timed borrowing exchange. Range, LOS, participation, speed and source consent are rechecked throughout. Shop theft is excluded. A completed source grant lasts for this match; abandoned borrowed vehicles can subsequently be mounted without another NPC exchange.

Lift plans preserve every road/connector vertex for swept collision. Only one authored lift route may match a spawn; missing, ambiguous or unusable plans disable that lift. Open routes stop at their end; closed routes loop continuously. Boarding and exiting require low speed and the same authored safe-stop trigger. Seats have stable indices; passenger route is null and steering/capture are unavailable.

Mount, dismount, board, exit and departure clear input/stamina movement memory and cancel capture. A vehicle abandoned within a connector retains only its private turn/lane geometry for the next rider, avoiding a position snap; no previous input buffer or stamina timer transfers. `forfeitPlayer` frees owner/seat/claim references through the existing trusted room boundary. Results freeze vehicle motion/exchanges; a fresh simulation creates fresh private state. T022 should leave mounted/passenger prediction disabled until accepted integration. T023/T024 rider/presentation binding is separate, and T026 owns richer interaction prompts.

## Physics decision

For this graph-constrained task, authored acceleration/braking, directed grade, turn geometry, fixed steps and upright swept collision provide the required authority and ground following. There is no suspension, rigid-body contact or free steering requirement to justify introducing cannon-es here. No dependency is added and no claim of cross-device rigid-body determinism is made. If future feel tests require suspension or dynamic impacts, a separate measured prototype should compare server cost and define replication/prediction boundaries before adoption (ARCHITECTURE / D021).
