// Embervale Expanse — screenshot scenes. ?shot=1..4 stages the real game
// (same world, HUD and rendering) in four rich tableaux for screenshots/.
export function applyShot(state) {
  const shot = new URLSearchParams(location.search).get('shot');
  if (!shot) return;
  state.shotMode = true;

  if (shot === '1') {
    // Title screen over Emberford Market at dawn.
    state.title = true;
    state.dayT = 0.365;
    state.player.x = 1650; state.player.y = 3220;
    state.vehicle.x = 1760; state.vehicle.y = 3230;
  } else if (shot === '2') {
    // Riding east on the Emberford -> Windmill Hill road, mail quest active.
    state.title = false;
    state.dayT = 0.40;
    state.player.x = 2280; state.player.y = 3025; state.player.angle = 0.06;
    state.player.moving = true;
    state.vehicle.x = state.player.x; state.vehicle.y = state.player.y;
    state.riding = true;
    state.coins = 240; state.fuel = 72; state.stamina = 100;
    state.quests.index = 2; state.quests.phase = 'deliver';
    state.waypoint = { x: 2900, y: 3150 };
  } else if (shot === '3') {
    // On foot at Windmill Hill, crystal quest under way, townsfolk nearby.
    state.title = false;
    state.dayT = 0.46;
    state.player.x = 2810; state.player.y = 3245; state.player.angle = -0.7;
    state.vehicle.x = 2705; state.vehicle.y = 3310; state.vehicle.angle = 0.4;
    state.coins = 185; state.fuel = 58; state.stamina = 82;
    state.quests.index = 1; state.quests.phase = 'collect'; state.quests.collected = 3;
    const windmill = state.npcs.filter((n) => n.home.id === 'windmill');
    windmill.forEach((n, i) => {
      n.x = 2890 + i * 130; n.y = 3300 - i * 55; n.tx = n.x; n.ty = n.y; n.wait = 99;
    });
  } else if (shot === '4') {
    // Big map open: whole valley, road network, route to the Sun Temple.
    state.title = false;
    state.bigMap = true;
    state.dayT = 0.42;
    state.player.x = 2900; state.player.y = 3220;
    state.vehicle.x = 2960; state.vehicle.y = 3260;
    state.coins = 512; state.fuel = 64;
    state.quests.index = 4; state.quests.phase = 'deliver';
  }
}
