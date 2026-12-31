# KINETA — GPU Navier-Stokes Fluid & Harmonic Synth

Real-time multi-pass WebGL fluid dynamics solver paired with a motion-to-music polyphonic Web Audio synthesizer, solid obstacle painting, magnetic vortex attractors, and WebM video capture.

## Features

- **Pure WebGL Navier-Stokes Pipeline:** Implements curl, vorticity confinement, divergence, 18-iteration Jacobi pressure projection, gradient subtraction, semi-Lagrangian advection, and 3D heightfield specular lighting directly in GPU ping-pong framebuffers (zero external libraries).
- **5 Curated Material Worlds:** Molten Gold (*Emas Cair*), Light-Mode Japanese Ink on Washi Paper (*Sumi-e Washi*), Abyssal *Bioluminesens*, Metallic *Ferrofluid*, and *Aurora Solar*.
- **4 Sculpting Tools:** Pigment Flow, Magnetic Vortex Attractors (up to 8 continuous swirl points), Solid Obstacle Brush (fluid splits and sheds turbulent eddies around drawn islands), and Radial Shockwave Ripples.
- **Motion-to-Music Polyphonic Synth:** Maps fluid gestures to **Gamelan Pelog** (Indonesian pentatonic), **Hirajoshi**, **Lydian Dream**, and **Dorian Noir** with stereo feedback delay.
- **Export:** Instant PNG artwork download and 6-second WebM video recording via `canvas.captureStream()`.

## Run Locally

Open `index.html` directly in Firefox or any WebGL browser — zero dependencies, zero build step.
