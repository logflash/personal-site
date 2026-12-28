"""Regenerate the demo with Python 3.12 and pygame, then run oxfmt on src/data/astar.json.

From the site root: python scripts/astar-flights.py ../UAV-Swarm-A-Star
Source: logflash/UAV-Swarm-A-Star at 1b59c22. No Python dependency at build time.
"""

import json
import os
import sys
from pathlib import Path

os.environ["SDL_VIDEODRIVER"] = os.environ["SDL_AUDIODRIVER"] = "dummy"
sys.path.insert(0, str(Path(sys.argv[1]) / "src"))
import astar_optimized as sim

sim.visible = False
sim.angles = 12
starts = [(12, 21), (12, 29), (45, 12), (45, 38), (42, 14), (7, 36)]
goals = [(38, 29), (38, 19), (15, 12), (13, 38), (43.25, 34), (7, 16)]


def fly(penalty):
    drones = [
        sim.playerAStar(None, *start, sim.radius, *goal, 1, penalty)
        for start, goal in zip(starts, goals)
    ]
    paths = [[start] for start in starts]
    for _ in range(300):
        # Unlike main_swarm, keep arrived drones in the scene at their actual
        # stopping positions. Sense all neighbors before advancing any drone.
        obstacles = [d for d in drones if not d.crashed]
        active = [d for d in obstacles if not d.success]
        if not active:
            break
        for drone in active:
            for other in obstacles:
                if drone is not other:
                    drone.detect(other)
        for drone, path in zip(drones, paths):
            if drone.success or drone.crashed:
                continue
            drone.control()
            drone.move()
            drone.reset()
            path.append([round(drone.x, 3), round(drone.y, 3)])

    expected = [True] * 6 if penalty else [False, False, True, True, True, True]
    if [d.success for d in drones] != expected or any(not (d.crashed or d.success) for d in drones):
        raise RuntimeError("Flight outcome changed. Review the scenario before updating the replay.")
    return paths


data = dict(goals=goals, baseline=fly(0), avoidance=fly(2))
output = Path(__file__).resolve().parents[1] / "src/data/astar.json"
output.write_text(json.dumps(data), encoding="utf-8")
