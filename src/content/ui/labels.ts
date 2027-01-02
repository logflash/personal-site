import type { ContextualMessage, SourceText } from '../../lib/displayText'

const messages = {
  navigation: {
    home: 'Home',
    resume: 'Resume',
    publications: 'Publications',
    projects: 'Projects',
    slideshows: 'Slideshows',
    contact: 'Contact',
    education: 'Education',
    experience: 'Experience',
    skills: 'Skills',
    notFound: 'Not Found',
    approach: 'Approach',
    evaluation: 'Evaluation',
    primary: 'Primary',
    language: 'Language',
    skip: 'Skip to content',
    backToTop: 'Back to top',
    theme: 'Toggle theme',
  },
  hart: {
    title: 'Image Generation on Mac',
    intro:
      'Four teammates and I ported HART, a text-to-image model built for NVIDIA GPUs, to Apple Silicon. Our goal was to generate a 1024 × 1024 image in under ten seconds on a Mac mini with 16 GB of memory.',
    process:
      'HART predicts a grid of tokens at each of 14 scales, from 1 × 1 to 64 × 64. Each token represents a visual pattern. In the illustration below, the coarse grids establish where the cactus sits against the sky. Each finer grid adds detail to the previous ones, sharpening the outline of the cactus and revealing its smile. Residual diffusion adds the finishing touches.',
    prompt: 'A smiling cactus in the desert',
    illustration: 'Final illustration',
    grid: 'Token grid',
    detail: 'Residual diffusion',
    port: 'We adapted the PyTorch implementation to run on Apple GPUs using Metal Performance Shaders (MPS). We also rewrote all four stages in MLX, Apple’s machine learning framework.',
    verify:
      'A small rounding error at one scale can change which tokens the model picks at the next. To find where the ports diverged from the original, we recorded intermediate results on an NVIDIA GPU using CUDA and replayed them on the Mac.',
    replay: 'Input to each scale',
    accumulated: 'Accumulated replay',
    strict: 'Strict replay',
    carry: 'Each MLX prediction feeds the next scale, so earlier errors can propagate.',
    reset:
      'We start each MLX scale with the recorded CUDA input so earlier token choices don’t carry over.',
    agreement:
      'In strict replay, MLX and CUDA agreed on the most likely token at 92.5% of 37,804 positions across four prompts. We saw the same agreement when we ran the original CUDA model at two different precisions.',
    prune:
      'To speed up the finest grids, we implemented a token pruning method called FastVAR in MPS. It saves the transformer’s outputs at 36 × 36. At 48 × 48 and 64 × 64, it recomputes the tokens furthest from the average and reuses the saved outputs for the rest.',
    fresh: 'Recomputed',
    reuse: 'Reused',
    mask: 'Illustrative token selection',
    measure:
      'We timed 16 prompts after warming up the model on a 16 GB M4 Mac mini. Pruning slowed down our initial MPS port because caching the results forced the Mac to swap more data to disk.',
    memory:
      'Between images, we released memory that PyTorch had reserved for reuse. We also halved the memory needed for the text encoder’s weights by storing them in 16 bits instead of 32. With room for FastVAR’s saved results, pruning cut generation time from 20.5 to 14.3 seconds per image.',
    timing: 'Mean seconds per image',
    original: 'Original MPS',
    tuned: 'Memory-optimized MPS',
    base: 'Without pruning',
    fast: 'With pruning',
    mlx: 'In MLX, we saved 1.33 GB by skipping an unused vision encoder. Our MLX port averaged 18.40 seconds per image. Token pruning and a custom Metal kernel in the image decoder cut that to 10.97 seconds.',
    quality:
      'HART normally makes two predictions at each scale, one with the prompt and one without. It uses the difference to guide the image toward the prompt. Skipping the second prediction at the final scale brought the average to 9.29 seconds per image.',
    source: 'MPS and MLX implementations, benchmarks, and validation tools',
    report: 'HART from NVIDIA to Apple Silicon GPUs',
    poster: 'Project poster',
    summary: 'Generated images and performance across Macs',
    cost: 'Pruning sometimes left visible blocks in smooth areas. Cutting off guidance at 36 × 36 brought the time down to 7.60 seconds but also changed details such as eyes and horizon lines. We skipped guidance only at 64 × 64 to retain more detail and still average under ten seconds of end-to-end latency per image.',
    baseline: 'MLX baseline',
    kernel: '+ FastVAR and Metal',
    cutoff: '+ Guidance cutoff',
    target: '10 s target',
    stages:
      'The text encoder turns the prompt into vectors. The autoregressive transformer uses these vectors and the grids it has already predicted to build the next grid. A residual diffusion model adds details the tokens missed. The image decoder converts the result into pixels.',
  },
  interp: {
    title: 'Behavior Cloning Interpretability',
    intro:
      'Three teammates and I taught a LeKiwi robot to approach a green block and stop. We trained a vision transformer to imitate our driving from camera images alone, a technique called ',
    bc: 'behavior cloning.',
    dataLead:
      'As we drove the robot, we recorded each camera frame alongside the velocity commands we sent. We published our datasets on ',
    question:
      'Then, we wanted to determine how early we could read the driver’s command from the transformer and whether we could reliably bias the robot’s actions towards certain behaviors at earlier layers of the network.',
    dataEnd:
      '. We used 120 demonstrations that included driving straight, moving sideways, turning, and combining turns with sideways motion. We also spun the robot in place to teach it to search for the block when it was out of view.',
    model:
      'The behavior cloning transformer (using the ViT-Tiny/16 architecture) divides each camera frame into patches and processes them through 12 layers. Each layer updates a summary of the image called the CLS token. From the final token, the robot predicts how fast to drive forward, move sideways, and turn.',
    probe: 'After each layer, we trained a linear model called a ',
    probeTerm: 'probe',
    probeEnd:
      ' to predict our driving commands from the CLS token. We measured how much variation each probe explained (R²) on held-out frames, giving equal weight to each command category.',
    steer: 'To ',
    steerTerm: 'steer',
    steerEnd:
      ' the model, we took the difference between the average tokens for moving forward and stopping. We shifted the token along this direction by a fixed amount and counted how often the prediction switched. We repeated the test for sideways motion and turning.',
    arena: 'Overhead view',
    cam: 'Front camera',
    record: 'Recorded commands',
    time: 'Time in the demonstration',
    rightward: 'Rightward',
    clockwise: 'Clockwise',
    forward: 'Forward',
    side: 'Sideways',
    turn: 'Turning',
    attention: 'Attention',
    mlp: 'MLP',
    layer: 'Layer',
    read: 'Probe R²',
    flip: 'Reversal rate',
    layers: 'Select a layer to compare both scores.',
    actions: 'Velocity component',
    finding:
      'At layer 6, the probe predicted forward speed with an R² of 0.85. Yet at that same layer, steering switched the prediction between stopping and moving forward in only about 11% of cases. At layer 7, R² barely changed, but the reversal rate rose to 94%.',
    patch:
      'We also replaced the CLS token with the average token for the opposite action, a technique called ',
    patchTerm: 'activation patching',
    patchEnd:
      '. This had little effect in early layers. At layer 9, it substantially changed the predicted speeds for forward motion, sideways motion, and turning.',
    real: 'The physical robot sometimes compensated for our interventions. When we induced a leftward movement at layer 6, the robot turned right to keep the green block in view.',
    interpretation:
      'The robot could have compensated in two ways. From demonstrations that combined sideways motion and turning, the transformer may have learned to issue both commands at once. It could also have corrected course a moment later, when the camera showed the block shifting to the right as the robot moved left. How much each mechanism contributed to the robot’s corrections remains an open question.',
    baseline: 'No steering',
    strafe: 'Move left',
    rotate: 'Turn left',
    demo: 'Robot motion',
    tap: 'Probe',
    video: 'Watch on YouTube',
    normalCaption: 'The robot approaches the green block using the original policy.',
    sideCaption: 'As the robot moves left, it can turn right to keep facing the block.',
    turnCaption: 'As the robot turns left, it can move right to keep the block in view.',
    videoNote: 'Layer 9 on YouTube',
    dataset: 'LeKiwi demonstrations',
    datasetDesc: 'Camera recordings and synchronized driving commands',
    source: 'Training code, model weights, and interpretability experiments',
    report: 'Inside a Navigation Policy: Emergent Structure in Behavior Cloning',
  },
  fmri: {
    title: 'fMRI Scene Decoding',
    storyLead: 'In ',
    storyTitle: 'The Tunnel Under the World',
    storyEnd:
      ', the main character relives the same day. In the first 14 minutes of the recording, the story cycles through his home, the bus, and his office.',
    intro:
      'The Narratives dataset includes functional MRI (fMRI) scans of people listening to this story. I analyzed data from 20 listeners to test how accurately a classifier could identify the setting from each brain region.',
    scan: 'I used a language model to label scene changes in the transcript. I checked the labels by hand, then aligned the scenes with the scans. Three took place at home, three on the bus, and two in the office.',
    delay:
      'The fMRI signal reflects changes in blood oxygenation that lag behind neural activity. At each voxel (a three-dimensional pixel), I averaged ten consecutive measurements starting about six seconds after each scene began. The scanner collected one measurement every 1.5 seconds, so each window lasted 15 seconds. This gave me eight activity patterns per listener.',
    train: 'I trained a linear support vector machine for each listener and evaluated it using ',
    method: 'leave-one-out cross-validation (LOOCV)',
    trainEnd:
      '. For example, to predict the setting at 5:26, I trained it on the other seven scenes from that listener. I did this for each of the eight scenes.',
    homeScene: { text: 'Home', context: 'The character’s home in the story' },
    bus: 'Bus',
    office: 'Office',
    test: 'Test',
    training: 'Training',
    visits: 'Scene openings in story order',
    result:
      'I ran the same test on nine brain regions individually and on the whole brain. A random guess among the three settings has a 33.3% chance of being correct.',
    finding:
      'Across the 20 listeners, the classifier averaged 61.3% accuracy using the medial prefrontal cortex alone, compared with 55.0% using the whole brain.',
    mpfc: 'Medial prefrontal cortex',
    whole: 'Whole brain',
    ppa: 'Parahippocampal place area',
    chance: 'Random guess',
    accuracy: 'Mean LOOCV accuracy',
    map: 'I wanted to know whether I could decode the setting outside the nine regions I’d chosen. To search the entire cortex, I grouped the Schaefer atlas’s 400 parcels by name across both hemispheres. I tested each of the 60 groups separately. The 18 groups that exceeded chance after correction for multiple comparisons appear in blue. More saturated blue indicates higher accuracy.',
    left: 'Left hemisphere',
    right: 'Right hemisphere',
    outer: 'Outer surface',
    inner: 'Inner surface',
    prev: 'Previous region',
    next: 'Next region',
    caveat:
      'The classifier performed best on TempPar (64.4%), a group that includes areas involved in language comprehension. The narrator says “bus” near the start of all three bus scenes, so the classifier could have used listeners’ responses to that word to distinguish the bus from the other settings.',
    phc: 'Hearing “bus” may also have prompted listeners to picture the scene. The parahippocampal place area is best known for responding to images of places. I used a group of parcels in the parahippocampal cortex (PHC) to approximate this area. From these parcels alone, the classifier identified the setting with 53.1% accuracy, suggesting that the PHC may help represent places even without visual input.',
    source: 'Analysis notebook, scene annotations, and figures',
    report: 'Scene decoding and comparisons across listeners',
  },
  timeskip: {
    title: 'Timeskip Diffusion Planning',
    intro:
      'In PointMaze (a common navigation benchmark in reinforcement learning), a simulated point mass must reach a goal in a maze without hitting a wall. Even a nearby goal can require a long detour.',
    contribution:
      'Two teammates and I developed a way to train a diffusion planner to choose the duration of each move, so we no longer had to guess the total travel time in advance.',
    plannerLead: { text: 'A ', context: 'Article before diffusion planner' },
    plannerTerm: 'diffusion planner',
    denoise:
      ' starts with random noise. A neural network estimates the noise at each step so the planner can gradually remove it and reveal a path from start to goal. In the original Diffuser, consecutive positions are one time step apart. Choosing the number of positions therefore fixes the duration of the trip. Too little time can force a shortcut through a wall. Too much can lead to unnecessary detours.',
    trainingLead:
      'We sampled recorded paths at uneven intervals and paired each position with the time to the next one. We called this gap a ',
    trainingTerm: 'timeskip',
    trainingEnd:
      '. We trained the neural network to estimate the noise we added to both positions and timeskips. This lets the planner vary the time between consecutive positions along a route.',
    guide:
      'For this U-Maze demo, we trained two versions of Eq-Net, a shift-equivariant neural network that applies the same filters along the route. One version uses fixed intervals (no timeskips), and the other learns timeskips. Both refine 32 positions (the circles) over 200 denoising steps.',
    outcome:
      'With fixed intervals, 32 positions give the planner just 31 steps, and the path hits the wall at step 13. The timeskip planner also predicts 32 positions, but finds a collision-free path around the wall. Interpolating between these positions using the predicted time intervals gives a trajectory spanning 161 timesteps, equivalent to 161 robot control actions.',
    fixed: 'Fixed interval',
    skip: 'Timeskip',
    start: 'Start',
    goal: 'Goal',
    noise: 'Denoising iteration',
    motion: 'Trajectory timestep',
    totalSteps: 'Trajectory timesteps',
    scrub: 'Denoising and trajectory',
    maze: 'Predicted path through a U-shaped maze',
    hit: 'Wall collision',
    success: 'Goal reached',
    rates:
      'We tested two neural networks, U-Net and Eq-Net, with and without timeskips on the same 100 start and goal pairs in each maze. A plan had to start and finish near the requested points, stay clear of walls, and avoid large jumps between consecutive positions. We checked each reconstructed position for collisions.',
    environment: 'Environment',
    fixedRate: 'Fixed interval solve rate',
    skipRate: 'Timeskip solve rate',
    open: 'Open',
    medium: 'Medium',
    u: 'U-Maze',
    finding:
      'Across 1,200 plans, timeskips raised solve rates by 27 to 42 percentage points. The largest gain came in the Medium maze, where Eq-Net solved 78 of 100 tasks with timeskips and 36 without them.',
    comparisonLead:
      'Eq-Net outperformed U-Net in all three mazes with fixed intervals. With timeskips, Eq-Net had the higher solve rate in Open and Medium, while U-Net had the higher rate in U-Maze (94% vs. 88%). Eq-Net’s advantage in five of the six comparisons may reflect better ',
    composition: 'temporal compositionality',
    comparisonEnd:
      ', the ability to combine route segments learned during training into a new path.',
    guidance: 'Flexible Reward Guidance',
    reward:
      'We gave higher rewards to smooth routes that started and ended near the requested points. At each denoising step, we backpropagated the reward through Eq-Net to find how to change the noisy plan to increase the reward. We used this gradient to adjust the plan while keeping Eq-Net’s parameters fixed.',
    penalty: 'Time penalty',
    penaltyLead:
      'To favor faster routes, we also tried penalizing the sum of the predicted timeskips (i.e., the total planned time). The weight ',
    penaltyEnd:
      ' sets how much reward we subtract per time step. In these three new Eq-Net runs, we varied only this weight and kept the start, goal, and initial noise fixed.',
    lesson:
      'In these runs, raising the penalty from 0.005 to 0.006 shortened the interpolated trajectory from 126 to 111 time steps. At 0.007, the path clipped the corner of the wall, showing how a stronger time penalty can favor a faster but infeasible route. For the solve rates reported above, we omitted the time penalty, equivalent to setting ',
    zeroWeight: ' = 0.',
    source: 'Training, trajectory reconstruction, and evaluation scripts',
    report: 'Timeskip training, reward guidance, and results across three mazes',
  },
  pacman: {
    title: 'Safety Value Iteration for Pac-Man',
    iteration: 'Value Iteration',
    filter: 'Safety Filter',
    intro:
      'A teammate and I solved a variant of Pac-Man with two coordinated ghosts. We computed an optimal survival policy (a map from states to actions) and used the same safety values to help Pac-Man pursue targets without risking capture.',
    pelletsLead: 'We placed a limited number of ',
    pelletsTerm: 'power pellets',
    pelletsEnd:
      ' in the maze. Each power pellet gave Pac-Man the ability to capture the ghosts, which were “vulnerable” for a few turns after Pac-Man consumed the power pellet. Captured ghosts never returned. With optimal play from a favorable start, Pac-Man could survive indefinitely and even “win” by eating both ghosts.',
    iterationLead: 'We used ',
    iterationTerm: 'value iteration',
    stateLead:
      ', an algorithm for solving finite Markov decision processes, adapted to account for adversarial ghost behavior. We had to design the ',
    stateTerm: 'state representation',
    stateEnd:
      ' to capture all the information needed to predict the outcome of any combination of moves. Each state contained the positions of Pac-Man and both ghosts, the locations of the remaining power pellets, and the time left to eat ghosts.',
    rule: 'We started by marking states where the ghosts had already caught Pac-Man as unsafe. For each possible Pac-Man move, we checked whether the ghosts could respond by forcing an unsafe state. If they could do so for every move, we marked the starting state unsafe too.',
    choice:
      'The filter checks the first move against every possible response by the ghost team. Even one unsafe response rules out the move.',
    right: 'Move right',
    down: 'Move down',
    player: 'Pac-Man',
    ghosts: 'Ghosts',
    pellet: 'Power pellet',
    responses: 'Ghost moves',
    diagram: 'Arrows show the proposed moves of Pac-Man and both ghosts at the junction.',
    trap: 'The ghosts close in. Next turn, they can catch Pac-Man either way.',
    lucky: 'The filter blocks moving right because the ghosts could trap Pac-Man.',
    escape: 'All four responses are safe. The filter lets Pac-Man move down.',
    safe: 'Safe outcomes',
    runs: 'For each combination of Pac-Man and ghost strategies, we ran 1,000 trials from random safe states in the same small maze shown above. Pac-Man survived by avoiding capture for 100 turns and won by eating both ghosts within that time. We counted every win as a survival, even if the game ended early.',
    optimal: 'Optimal ghosts',
    greedy: 'Greedy ghosts',
    strategy: 'Strategy',
    survive: 'Pac-Man survives',
    win: 'Pac-Man wins',
    policy: 'Survival policy',
    penalty: 'A* + penalty',
    reachable: 'A* + reachable set',
    filtered: 'A* + safety filter',
    baselines:
      'We compared the survival policy and filtered A* with two baselines. One baseline added 100 to the A* score for unsafe states. The other excluded the ghosts’ ',
    reachableTerm: 'forward-reachable sets',
    reachableEnd: ', the positions they could reach within a fixed number of turns.',
    result:
      'A* plans a route to the nearest power pellet when a ghost is close. While the ghosts are vulnerable, A* targets the nearest ghost instead.',
    outcome:
      'Against optimal ghosts, Pac-Man survived all 1,000 trials with the survival policy (without the A* targeting) and all 1,000 with filtered A*. The filter overruled A* on 14.3% of turns. The ghosts caught Pac-Man 193 times with the penalty baseline and 231 times with forward-reachable sets.',
    loop: 'In one trial, the survival policy kept Pac-Man moving between these two states. Both guaranteed survival, so getting closer to the pellet offered no advantage and both teams made no further progress.',
    stalemate: 'Stalemate',
    source: 'C++ solver, safety filter, and evaluation scripts',
    report: 'Game rules, safety guarantees, and experimental results',
    guarantee:
      'We repeated this process until no new states were marked unsafe. From any remaining state, Pac-Man can survive indefinitely, even if he never wins.',
    example:
      'In this demo, one power pellet is three steps right, the other four steps down. Pac-Man and both ghosts move at once. Each ghost can go left or right.',
    opponents:
      'We tested all four strategies against two ghost teams. Optimal ghosts coordinate to trap Pac-Man. Greedy ghosts independently take the shortest path to Pac-Man.',
    why: 'The difference was in wins: filtered A* won 519 games (51.9%) and the survival policy won 10 (1.0%). When several moves were equally safe, A* could choose the one that brought Pac-Man closer to a power pellet or a vulnerable ghost.',
  },
  astar: {
    title: 'Rapid A-Star for Simulated Swarms',
    intro:
      'How far ahead should a drone plan when obstacles move? I adapted A* to balance energy use, progress toward a goal, and collision risk.',
    experiment:
      'I simulated six quadcopters with different goals. The blue and gold drones are on a collision course unless they change paths.',
    baseline: 'No penalty',
    avoidance: 'Proximity penalty',
    airspace: 'Six simulated flights with trails and ring-shaped destinations',
    scrub: 'Flight time',
    crossing: 'Jump to crossing',
    crash: 'Collision',
    arrive: 'All six reached their goals.',
    guide: 'Rings mark the goals. Switch runs to compare the same instant.',
    model:
      'I used momentum theory to estimate rotor power P from thrust T, flight speed v, and tilt α. The induced airspeed u is the extra speed the rotors give the air as it passes through them. I solved for u with Newton’s method. In a hover, v is zero but u is positive, so the drone still needs power to stay aloft. Each step lasts 0.1 seconds of simulated time.',
    physics: 'Flight energy',
    speed: 'Flight speed',
    thrust: 'Thrust',
    weight: 'Weight',
    drag: 'Drag',
    energy: 'Energy per step',
    forceDiagram: 'Side view of the forces on a drone in steady flight',
    sensing: 'Simulated LiDAR',
    rays12: '12 rays',
    rays24: '24 rays',
    rays36: '36 rays',
    hits: 'Rays that hit',
    lidar:
      'To give each drone a local view of its surroundings, I simulated a LiDAR scan. I cast evenly spaced rays and kept only the first point each ray hit. A small obstacle could slip between rays, and a closer obstacle could hide one behind it.',
    scan: 'Overhead view of rays stopping at the nearest obstacle',
    tree: 'Penalized A*',
    score:
      'My planner explores the lowest score first. I used the energy spent along the path (Σg), the remaining distance as a heuristic (h), and the penalty at the candidate position (p). The sum ranks routes, so the score itself is not a measure of energy.',
    step: 'Step',
    first:
      'The top route leads. Its first move costs less energy than the more direct middle route.',
    second:
      'The lower route would win with 47. The nearby obstacle adds 15, so the top route keeps the lead at 50.',
    third:
      'The middle route wins. Its last move costs just 16, making up for the more expensive start.',
    hover:
      'In my model, flying at 5 m/s uses slightly less energy per step than hovering. At higher speeds, drag pushes the cost back up.',
    explain:
      'In this simplified example, blue marks the lowest-scoring route for the selected step. Selecting a score shows how it was calculated.',
    firstMiddle:
      'The middle route gets closer to the goal, but uses 6 more units of energy than the top route.',
    firstBottom:
      'The lower route costs as much energy as the top one but leaves more distance to cover.',
    secondTop:
      'The top route still leads. Its second move costs 23, bringing the energy total to 42.',
    secondMiddle: 'The middle route is closest to the goal, but its energy cost is already 49.',
    thirdTop:
      'The top route now ties the middle one on energy, but finishes farther from the goal.',
    thirdBottom:
      'The lower route uses the least energy, but the obstacle still adds 10 to its score.',
    search:
      'A shorter route can use more energy. Even in a hover, the rotors push air down to support the drone. In forward flight, it also tilts to counter drag.',
    plan: 'A drone can coast or accelerate in eight directions every 0.1 seconds. That gives nearly 3.5 billion paths per second. I kept A* searches short to react to moving obstacles.',
    penalty:
      'A drone needs time to turn. I added a penalty for flying within five meters of a detected point. Halving the distance doubles the penalty.',
    detail: 'Distance between centers',
    clearance:
      'In this demo, I set each drone to plan one step ahead using 12 sensor rays and a custom adaptation of the A* pathfinding algorithm. With the penalty, the blue drone takes a detour to let the gold drone pass. All six drones reach their goals without colliding.',
    tests:
      'I varied how many steps each drone flew before planning again. I ran 4,200 trials across eight scenarios, from a single stationary obstacle to a swarm of six drones. Each row combines 840 trials across all sensor and penalty settings.',
    rate: 'Crash rate by planning horizon',
    steps: 'Steps ahead',
    crashes: 'Crashes',
    takeaway:
      'Three steps (0.3 seconds) gave the lowest crash rate. Planning farther ahead meant flying longer before reacting to a change in the environment.',
    result:
      'At three steps, the drones reached their goals in 117 of 120 trials with 12 sensors and the inverse-distance penalty, up from 94 of 120 without a penalty.',
    findings: 'Flight model, experimental design, and results',
    source: 'Python simulator and example flights',
  },
  pqueue: {
    title: 'Priority Queue Accelerator',
    lead: 'Waiting for a ',
    term: 'heap priority queue',
    intro:
      ' to rebalance after each push or pop leaves most of the hardware idle. For a course project, a teammate and I increased throughput by allowing several levels to rebalance in parallel. Consecutive pushes or pops can start two cycles apart, an O(1) interval regardless of heap size.',
    designTitle: 'Design',
    project:
      'First, we designed a priority queue accelerator for a RISC-V processor. Push inserts a value into the queue. Pop removes and returns the largest value.',
    design:
      'We built a binary max-heap from 32-bit registers. Each parent has its own circuit to compare both children and swap with the larger one if needed. The largest value rises to the root.',
    before: 'Before the clock edge',
    after: 'After the clock edge',
    swap: '87 swaps with 81 in one cycle. A circuit farther down the heap can make another swap at the same time.',
    overlapIntro:
      'Suppose we push 87, then 96. Each push takes four cycles. Waiting for 87 to reach the root delays 96 until cycle 5. My pipeline starts 96 on cycle 3, when the two pushes can use separate registers. Both finish in six cycles instead of eight.',
    cycle: 'Clock cycle',
    serial: 'One push at a time',
    pipelined: 'Pipelined pushes',
    play: 'Play',
    pause: 'Pause',
    again: 'Play again',
    previous: 'Previous cycle',
    next: 'Next cycle',
    insert: '87 enters at the bottom. It has three levels to climb.',
    first: '87 swaps with 59. Its next swap will use registers higher up the tree.',
    wait: '87 passes 73. The bottom level sits idle while 96 waits.',
    single: '87 reaches the root. Only now can the next push begin.',
    start: '96 enters the heap after waiting four cycles.',
    climb: '96 swaps with 73. The top of the heap is idle.',
    overlap: '87 passes 73 while 96 enters at the bottom. Both pushes are now in flight.',
    double:
      'Two swaps on one clock edge. 87 swaps with 81 at the root while 96 swaps with 73 below.',
    near: '96 swaps with 81. Only 87 is still above it.',
    endSlow: '96 reaches the root. Two pushes took eight cycles.',
    endFast:
      '96 reaches the root. Overlapping the pushes saved two cycles, with the same final heap.',
    performance: 'Performance',
    model:
      'When pushing consecutive new maxima into a mostly full heap, the performance gain from pipelining increases with the height of the heap. This timing model extends the example to four pushes, each setting a new maximum. Each square is one cycle. Squares in the same column happen at the same time.',
    slots: 'slots',
    cycles: 'cycles',
    latency: 'Time for one push',
    interval: 'Time between pipelined pushes',
    result:
      'Our heap held 511 values. A new maximum could take nine cycles to reach the root, but four such pushes took just 15 cycles in the model, down from 36. Pipelining increases the throughput of consecutive pushes, even though the latency of a single push is still O(log n).',
    tradeoff:
      'The two-cycle interval also holds for consecutive pops. Switching from pushes to pops can stall the processor, since a pop has to wait for the largest value to reach the root.',
  },
  solar: {
    perturb: 'Perturb and observe (P&O)',
    gradient: 'Gradient descent (GD)',
    fixed:
      'The controller changes the duty cycle by one timer count and checks the panel voltage and power. If power rises, it keeps stepping in the same direction. If power falls, it reverses.',
    variable:
      'The controller estimates the slope of the power curve from a pair of power measurements at adjacent duty cycles. The sign of the slope tells it which way to move, and steeper slopes warrant larger steps.',
    comparison: 'Comparison of MPPT Algorithms',
    trial:
      'I averaged three trials per method at each starting duty cycle. Once the controller settled, I measured the voltage across the resistor with a multimeter to calculate how much power reached the load.',
    start: 'Starting duty cycle',
    load: 'Load',
    panel: 'Panel',
    method: 'Method',
    title: 'Solar Charging Controller',
    on: 'Switch on',
    off: 'Switch off',
    charging:
      'With Q1 on, the panel supplies the load through the inductor L1, which stores energy in its magnetic field.',
    discharging:
      'With Q1 off, L1 releases stored energy. The current keeps flowing through the load and back through the diode D2.',
    zoom: 'Enlarge schematic',
    duty: 'Duty cycle',
    source: 'Teensy firmware for manual control, power measurements, and MPPT.',
    report: 'Project report',
    summary:
      'Circuit design, experimental setup, and measurements across four starting duty cycles.',
    intro:
      'I wanted to learn how a solar charger works, down to the individual components. I built one on a breadboard, used a camping lamp as the sun, and wired up a 100 Ω resistor in place of a battery.',
    hardware: 'Schematic',
    circuit:
      'I designed a buck converter to step down the panel voltage (PV+). As transistor Q1 turns on, its source voltage rises toward the panel voltage. The challenge was keeping the gate several volts above the source throughout that rise so Q1 would stay fully on and dissipate less power as heat.',
    pump: 'So, I built a bootstrap charge pump around the IR2110 gate driver. With Q1 off, a 12 V supply charges capacitor C1 through diode D1. The lower terminal of C1 is wired to Q1’s source, so both share the same voltage relative to ground. As Q1 turns on, that voltage rises. D1 blocks current from flowing back into the supply, so the voltage at the upper terminal rises by nearly the same amount. The driver uses that higher voltage to keep Q1 fully on.',
    benchSetup:
      'I tested the converter with a steady 12 V supply to isolate its response from changes in lighting. I varied the duty cycle by hand and checked how quickly the output settled and how much voltage ripple remained. I chose a 100 Ω load before comparing the two algorithms. At a given output voltage, a lower resistance risked overheating the resistor, while a higher resistance made the current harder to measure.',
    gate: 'Gate drive',
    sensor: 'Sensor',
    sensing:
      'I connected the INA3221 between the panel and the converter. It measures the voltage drop across a 100 mΩ shunt to sense current and sends readings to the Teensy over I²C.',
    bootstrap:
      'The Teensy sends a 3.3 V pulse to HIN. The IR2110 drives the gate through R1 using the voltage across C1, between its VB and VS pins.',
    close: 'Close schematic',
    bench: 'Validation',
    board: 'Breadboard',
    converter: 'Converter',
    clip: 'The metal tab on Q1 doubles as its drain terminal. I clipped the panel lead from the sensor straight to that tab, which made it easy to swap in a bench supply for testing.',
    control:
      'I programmed the Teensy to send pulses to the gate driver. I added a 10 Ω resistor between the driver and Q1 to damp oscillations during switching.',
    calibration:
      'I wired the panel to channel 1 of the INA3221 board and checked its voltage and current readings against a multimeter under different lighting conditions.',
    guide:
      'I programmed the Teensy to vary the duty cycle, i.e., the fraction of each switching period that Q1 stays on. Each step changed the load seen by the panel, and the Teensy recorded the resulting power.',
    measured: 'Panel power',
    resultLead:
      'The curve has several peaks. To see where the controller would settle, I programmed the Teensy to search for maximum panel power (using',
    tracking: 'maximum power point tracking',
    /** @context Introduces the abbreviation MPPT after the full term. */
    abbreviation: ', or',
    resultEnd: ') in two ways.',
    lesson:
      'If I had measured only the power drawn from the panel, I would have chosen P&O. What mattered was how much power reached the 100 Ω load, and GD delivered more at all four starting duty cycles.',
  },
  pacbot: {
    title: 'Pacbot Infrastructure',
    intro:
      'In the Pacbot Robotics Competition, student teams build autonomous robots that play Pac-Man in real time in a physical maze. I built the software that tracks the robot, simulates its encounters with virtual ghosts, and streams the game state back to browsers and robot clients.',
    architecture: 'Architecture',
    tracking: 'Computer vision',
    camera: 'Camera views',
    upper: 'Camera 1',
    lower: 'Camera 2',
    projector: 'Projector',
    scale: '3.5 in per cell · 7 in per corridor',
    grid: 'Maze coordinates',
    observed:
      "The ceiling projector casts the white pellets and four colored ghost positions onto the maze floor, in real-time as the game server sends new updates. The cameras track the robot using ArUco markers at the corners of each maze half and at the robot's position.",
    corrected:
      'The first camera covers rows 0–15. Adding 16 to the second camera’s row numbers gives rows 16–30. The robot and ghosts now share one map, with the robot at row 5, column 18.',
    projection:
      'I used OpenCV to correct for perspective in each half of the maze. Four corner markers let me map the robot’s position without transforming the entire camera frame.',
    position: 'Position (5, 18) · 3 bytes',
    snapshot: 'Game state · 159 bytes',
    movement: 'Position updates',
    engine: 'Game loop',
    broadcast: 'Live updates',
    engineInfo:
      'I implemented the game clock and ghost behavior in Go. The simulation runs independently of the camera. Initially, the engine moves all four ghosts together every 12 ticks, checks for collisions, and plans their next moves using the original Pac-Man’s targeting algorithms.',
    interpolation:
      'If the tracker skips cells, e.g., by jumping from (3, 15) to (5, 18), the engine uses breadth-first search to find a shortest path around the wall. I added ghost collision checks and pellet collection at every step along that path.',
    brokerInfo:
      'On each tick, the engine sends a snapshot through a Go channel to a WebSocket broker. I gave each client its own buffer so a slow connection can skip an update without delaying the others.',
    consoleInfo:
      'The Svelte web client renders the remaining pellets and ghost positions for the projector above the maze.',
    bot: 'Robot client',
    console: 'Web client',
    botDetail:
      'Each team’s Python client uses the robot’s position and the locations of nearby ghosts to plan its next move.',
    source: 'Game engine, web console, and sample clients for tracking and robot control.',
  },
  navmemo: {
    lead: { text: 'I developed', context: 'introduce Navmemo and its purpose' },
    intro: 'to remember where readers left off as they navigate between pages or switch languages.',
    guide:
      'Try the mini browser below. Expand a train’s stops and switch languages, or open a train and use the back arrow. Watch which train stays in view and which stops stay open.',
    forward: 'Forward',
    browser: 'Train browser',
    unavailable: 'Couldn’t load that language. Please try again.',
    translated:
      'The timetable changed languages. The same departures and open stops stayed in view.',
    session: 'Optional session storage keeps your place across reloads in the same tab.',
    visit: 'Back and Forward restore each visit separately, even for the same URL.',
    panels: 'Navmemo restores filters and open panels before it scrolls.',
    anchor: 'Stable IDs keep the same item in view when new rows appear above it.',
    site: 'I pair translated pages so Navmemo can find the same section even when the text wraps differently.',
    remember:
      'Select a train name to see its route. The arrows above revisit earlier or later pages.',
    departures: 'Departures',
    airport: 'Airport Express',
    local: 'Harbor Local',
    park: 'Park Street',
    central: 'Central Station',
    museum: 'Museum Square',
    airportStop: 'Airport',
    stops: 'Stops',
    return: 'Back to departures',
    added: 'A 10:15 train was added.',
    route:
      'The toolbar’s back arrow revisits the timetable. The link above the route adds a new visit to history. Both restore the scroll position and open stops.',
    restored:
      'Navmemo kept the same part of the timetable in view, even with the extra 10:15 train.',
    newTrain: 'New',
  },
  tools: {
    progress: 'Font transition',
    instrument:
      'I register brand() as fixed and t() as the translation function. Orbit stays out of the translation files.',
    empty: 'The patch contains only the two new labels, with space for each translation.',
    filled: 'I enter the Spanish and Japanese translations in the patch.',
    dry: 'A dry run previews the changes without writing to either file.',
    verified: 'The check passes. Switch languages to see the translated controls.',
    next: 'Next',
    back: 'Back',
    restart: 'Start over',
    developed: 'I developed',
    glyphEnd: 'to morph text between fonts during page transitions.',
    glyphGuide: 'Drag the slider or switch fonts mid-animation.',
    sans: 'Sans serif',
    serif: 'Serif',
    geometry: 'At build time, Glyphflux matches the outlines of each letter across fonts.',
    motion: 'A new click redirects the motion from its current position.',
    site: 'The heading above uses the same animation when you open this page from Projects.',
    built: 'I built',
    mojiEnd: 'to catch untranslated text and update just the translations affected by my edits.',
    trace: 'Mojilint traces text through TypeScript and JSX to find where it came from.',
    classify: 'requires all visible text to be marked as localizable or invariant.',
    changes: 'shows which localizable strings changed and need review.',
    replace: 'lets me replace just the outdated translations in a single patch.',
    source: 'Source code, examples, and tests.',
    versions: 'Installation and published versions.',
    mojiGuide: 'I’ll use Mojilint to translate the controls in Orbit, a small animation app.',
    check: 'Mojilint flags the app name and both button labels as hardcoded text.',
    diff: 'I mark Orbit as a brand and move the buttons into en.json. Mojilint lists the missing translations.',
    apply:
      'I fill in the four translations. Mojilint saves them to es.json and ja.json. Try switching languages.',
  },
  gt: {
    contributions: 'Explore selected contributions',
    slides: 'Google Slides',
    lottie: 'Lottie',
    replay: 'gt-rrweb',
    intro:
      'Much of my work at General Translation (GT) involved building translation agent workflows and automating visual quality assurance (QA). Three projects illustrate how I approached these challenges.',
    deck: 'I built and deployed a service that translates Google Slides presentations and adjusts the formatting so the translated text fits on each slide. Slidesgo created the original English presentation below. My pipeline translated it into four languages.',
    challenges: 'Challenges',
    solutions: 'How I solved them',
    slideNames: 'Translating slides independently can give repeated content multiple translations.',
    slideSpace:
      'When a translation takes up more space than the original, it can overlap neighboring elements and make parts of the slide difficult or impossible to read.',
    slideMatch:
      'I used GT’s existing infrastructure to translate repeated text consistently across slides.',
    slideFit:
      'I built a visual QA pipeline that detects text overflow and adjusts formatting automatically.',
    motion:
      'I adapted my work on Google Slides to translate Lottie animations. Lottie stores graphics as vector shapes and specifies where and when each label appears. The original English animations come from Ramp, Databricks, and MongoDB. My pipeline generated the translated versions.',
    labelRepeat:
      'Lottie has no layout engine. A speech bubble stays the same size when the text inside it gets longer.',
    labelOverlap: 'Labels appear at different times, so no single frame shows every translation.',
    labelMatch:
      'I built a pipeline that matches labels to their shapes and uses vision-language models and design rules to resize the shapes or shift nearby elements.',
    labelFix:
      'I automated the propagation of formatting fixes across only the keyframes containing the affected text, helping to improve token efficiency of visual QA-heavy steps.',
    recording:
      'I conceived and built gt-rrweb to reuse a website’s existing translations. Developers can record a product demo once and replay it in any language the website supports. I use it on this site, where holding my avatar for one second starts a recording that can be replayed in English, Spanish, or Japanese.',
    slideHierarchy:
      'Shrinking all the text in a slide to fit one long title can make smaller labels hard to read.',
    labelTime: 'A wider speech bubble can overlap a nearby icon later in the animation.',
    labelReview: 'It selects a set of frames (which I call ',
    keyframes: 'keyframes',
    reviewEnd:
      ') that collectively show every text label at rest. A vision model compares these frames with the pre-translation ones to flag any formatting regressions.',
    slideSizing:
      'My pipeline preserved relative font sizes within each slide, even within a single text box. Equal sizes stayed equal, and larger text stayed larger. On slide 4, translating English to Spanish reduced all four section headings from 18 to 15 pt and their captions from 14 to 11 pt.',
    example: 'Example language',
    slidesLink: 'Translating Google Slides',
    lottieLink: 'Translating Lottie animations',
    replayLink: 'Try my gt-rrweb demo',
    pdf: 'Full presentation (PDF)',
    slide: 'Slide',
    previous: 'Previous slide',
    next: 'Next slide',
    animation: 'Animation',
    scrub: 'Playback position',
    agents: 'AI agents',
    analytics: 'Analytics',
    database: 'Database',
    homepage: 'Homepage',
    lakehouse: 'Lakehouse',
    lineage: 'Data lineage',
    pipeline: 'Data pipeline',
    platform: 'Platform',
    graph: 'Graph',
    operational: 'Operations',
    text: 'Text search',
    transactional: 'Transactions',
    vector: 'Vector search',
    accounting: 'AI accounting',
    expenses: 'Card expenses',
    procure: 'Purchasing',
    kanban: 'Kanban board',
    questions: 'Questions',
  },
  walkthrough: {
    intro: 'I created',
    introEnd: 'at General Translation to automatically internationalize product demos.',
    demo: 'Demo',
    features: 'Features',
    guide: 'Record a few changes to the forecast, then replay them in another language.',
    forecast: 'Weather forecast',
    boston: 'Boston',
    madrid: 'Madrid',
    tokyo: 'Tokyo',
    rain: 'Light rain',
    sun: 'Sunny',
    cloud: 'Partly cloudy',
    again: 'Record again',
    preparing: 'Preparing…',
    failed: 'Couldn’t load the demo. Please try again.',
    local:
      'The replay uses the same translations as the site. You can switch languages mid-replay.',
    pointer: 'When a translation moves a button, the cursor follows it.',
    avatar:
      'Holding my avatar in the top left starts the site-wide recorder I built with gt-rrweb.',
    fork: 'My fork adds support for Glyphflux transitions and synchronized scrolling.',
    upstream: 'The General Translation monorepo, where I originally developed gt-rrweb.',
  },
  slides: {
    credit: 'I designed and animated these presentations using',
    creditEnd: ' and custom Vue components.',
    language:
      'A review of the design choices that have shaped modern LLM architectures, from residuals and self-attention to GQA and MoE.',
    sleep:
      'An overview of a new pipeline I developed and validated, to recover multiple sleepers’ breathing and heartbeats from radar.',
    languageCount: '21 slides',
    sleepCount: '12 slides',
    decks: 'Decks',
    template: 'Template',
    example: 'How long is a typical wait?',
    preview: 'Try the four-slide example I use as a starting point for new presentations.',
    code: 'Code',
    customize: 'To make your own deck, copy the template and edit slides.md.',
  },
  identity: {
    pronunciation: '/ˈiːən hɛnˈriːkɛs/',
  },
  actions: {
    hide: 'Hide details',
    typeface: 'Change typeface',
  },
  recording: {
    /** @context Start capturing interactions on this page for replay. No audio or video. */
    start: 'Start recording',
    stop: 'Stop recording',
    open: 'Open recording',
    invalid: 'Invalid recording file',
    replay: 'Recording replay',
    close: 'Close replay',
    loading: 'Loading replay',
    unavailable: 'Couldn’t load the replay.',
    startFailed: 'Couldn’t start recording. Please try again.',
    retry: 'Try again',
  },
  publication: {
    citation: 'Citation',
    copyCitation: 'Copy citation',
    copyBibtex: 'Copy BibTeX',
    copyLink: 'Copy link',
    copied: 'Copied!',
    manual: 'Select and copy the text below',
  },
  projects: {
    filter: 'Filter projects',
    all: 'All',
    mlRobotics: 'ML + Robotics',
    systems: 'Systems',
    tooling: 'Tooling',
    stars: 'GitHub stars',
  },
  calendar: {
    label: 'GitHub contribution calendar',
    minimum: 'Minimum contributions per day',
    unfiltered: 'All days',
    keyboard: 'Use arrow keys to explore days; Home and End jump to the first and last day.',
    scroll: 'Scroll to see more months',
    one: 'contribution',
    many: 'contributions',
    less: 'less',
    more: 'more',
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
  seoTitles: {
    resume: 'Résumé – Ian Henriques',
    'resume/general-translation': 'Translating Slides, Animations and Demos at General Translation',
    publications: 'Publications in Machine Learning for Health – Ian Henriques',
    projects: 'Software, Machine Learning and Hardware Projects – Ian Henriques',
    'projects/navmemo': 'Implementing Navmemo for Scroll Restoration Across Languages',
    'projects/mojilint': 'Developing Mojilint to Find Untranslated Text in TypeScript and JSX',
    'projects/glyphflux': 'Designing Glyphflux for Smooth Font Morphing in JavaScript',
    'projects/gt-rrweb': 'Creating Multilingual Session Replay with gt-rrweb',
    'projects/hart-mac': 'Porting HART Image Generation to Apple Silicon with MPS and MLX',
    'projects/slideshows': 'Building Vue Components for Research Presentations with Slidev',
    'projects/interp': 'Training and Probing Vision Transformers for Robot Navigation',
    'projects/fmri': 'Using fMRI to Study How the Brain Responds to Narrated Scenes',
    'projects/timeskip': 'Adding Time Skips to Diffusion Planning for Maze Navigation',
    'projects/safety': 'Solving Pac-Man as a Pursuit-Evasion Game with Value Iteration',
    'projects/pqueue': 'Designing a RISC-V Hardware Priority Queue in Verilog',
    'projects/pacbot': 'Creating and Maintaining the Pacbot Robotics Competition Infrastructure',
    'projects/solar': 'Building a Solar Charge Controller for Maximum Power Point Tracking',
    'projects/astar': 'Implementing a Drone Energy Model to Test A* Swarm Planning',
  },
  seoDescriptions: {
    resume:
      'Explore Ian Henriques’s education at MIT and Princeton, research, and engineering work at General Translation and NVIDIA. Download a PDF résumé.',
    'resume/general-translation':
      'How I automated visual checks for Google Slides and Lottie translations and built multilingual session replay at General Translation.',
    publications:
      'Research by Ian Henriques and collaborators on detecting type 2 diabetes from smartwatch data and continuous glucose monitoring in everyday life.',
    projects:
      'Explore Ian Henriques’s engineering projects through interactive demos, source code and reports on web development, machine learning, robotics and hardware.',
    'projects/navmemo':
      'Try Navmemo on this page and see how it restores reading position and expanded sections after navigation or a language change.',
    'projects/mojilint':
      'How Mojilint traces strings through TypeScript and JSX to catch untranslated text before it reaches the screen. Step through a linting example in your browser.',
    'projects/glyphflux':
      'Try an interactive font morphing demo and see how I designed Glyphflux to animate the shapes of letters as text changes fonts.',
    'projects/gt-rrweb':
      'Record a demo and replay it in another language. See how my fork of gt-rrweb keeps clicks aligned when translation changes the layout.',
    'projects/hart-mac':
      'How we ported HART from CUDA to an M4 Mac mini and used memory optimizations and token pruning to generate an image in under ten seconds.',
    'projects/slideshows':
      'Explore my Slidev presentations and the Vue components I built for reusable diagrams and animations that run forward and backward.',
    'projects/interp':
      'Which transformer blocks influence a robot’s next action? We trained navigation policies by behavior cloning and probed how they make decisions.',
    'projects/fmri':
      'How I used fMRI recordings of people listening to stories to identify brain regions that respond selectively to descriptions of different scenes.',
    'projects/timeskip':
      'How we added time skips to a diffusion planner so that rewards could guide how much time an agent spends on different parts of a maze route.',
    'projects/safety':
      'How we used value iteration to study when Pac-Man can escape, when the ghosts can force a capture and which strategies guarantee safety.',
    'projects/pqueue':
      'How we pipelined a hardware priority queue for a RISC-V processor to accept consecutive pushes or consecutive pops every two clock cycles.',
    'projects/pacbot':
      'How the Pacbot game server, computer vision tracker, web console and robot clients work together during a robotics competition.',
    'projects/solar':
      'How I combined a power sensor, a buck converter and feedback control to test algorithms for extracting more power from a solar panel.',
    'projects/astar':
      'How I modeled quadcopter energy consumption to test whether an A* variant could reduce power use and avoid collisions in simulated swarms.',
  },
  metadata: {
    description:
      'Ian Henriques – Ph.D. student at MIT working on signal-based foundation models for medical applications.',
    jobTitle: 'Ph.D. student',
    missing: 'Page not found',
  },
}

// The sync script registers every leaf in the translation catalog.
// Use { text: 'Record', context: 'verb' } only when a separate GT identity is needed.
type Sources<T> = T extends string | ContextualMessage
  ? SourceText
  : { readonly [K in keyof T]: Sources<T[K]> }
export default messages as unknown as Sources<typeof messages>
