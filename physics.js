const Physics = (() => {
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function circleCircle(a, b, extra = 0) {
    return distance(a, b) <= a.r + b.r + extra;
  }

  function resolveParticleBounds(particle, center, drumRadius, restitution = 0.72) {
    const dx = particle.x - center.x;
    const dy = particle.y - center.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const maxDist = drumRadius - particle.r;
    if (dist > maxDist) {
      particle.x = center.x + dx / dist * maxDist;
      particle.y = center.y + dy / dist * maxDist;
      const nx = dx / dist;
      const ny = dy / dist;
      const vn = particle.vx * nx + particle.vy * ny;
      if (vn > 0) {
        particle.vx -= (1 + restitution) * vn * nx;
        particle.vy -= (1 + restitution) * vn * ny;
      }
    }
  }

  function stepParticles(particles, center, dt, angularVelocity, drumRadius, inkSpills) {
    for (const p of particles) {
      const dx = p.x - center.x;
      const dy = p.y - center.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      const spinForce = angularVelocity * angularVelocity * (0.42 + p.density * 0.18) * dt;
      p.vx += nx * spinForce;
      p.vy += ny * spinForce;

      // Coriolis-like tangential response makes the spin feel tactile.
      p.vx += -ny * angularVelocity * 0.08 * dt;
      p.vy += nx * angularVelocity * 0.08 * dt;

      p.vx *= Math.pow(0.985, dt * 60);
      p.vy *= Math.pow(0.985, dt * 60);

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      resolveParticleBounds(p, center, drumRadius);

      for (const spill of inkSpills) {
        if (!spill.active) continue;
        if (circleCircle(p, spill, 0)) {
          p.vx *= 0.35;
          p.vy *= 0.35;
          spill.hit = true;
        }
      }
    }

    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const a = particles[i];
        const b = particles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const overlap = a.r + b.r - dist;
        if (overlap > 0) {
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * overlap * 0.5;
          a.y -= ny * overlap * 0.5;
          b.x += nx * overlap * 0.5;
          b.y += ny * overlap * 0.5;
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const impulse = rvx * nx + rvy * ny;
          if (impulse < 0) {
            a.vx += impulse * nx * 0.5;
            a.vy += impulse * ny * 0.5;
            b.vx -= impulse * nx * 0.5;
            b.vy -= impulse * ny * 0.5;
          }
        }
      }
    }
  }

  return { clamp, distance, circleCircle, resolveParticleBounds, stepParticles };
})();
