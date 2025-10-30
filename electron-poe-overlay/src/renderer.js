// renderer.js
window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('treeCanvas');
  const ctx = canvas.getContext('2d');
  const pobInput = document.getElementById('pobInput');
  const loadPobButton = document.getElementById('loadPob');

  // --- State Management ---
  let treeData = null;
  let pobData = null;
  let allocatedNodes = new Set();
  let activeTree = null;

  // --- Panning and Zooming State ---
  let scale = 0.1;
  let panOffset = { x: 0, y: 0 };
  let isInteractive = true; // Controlled by the main process
  let isDragging = false;
  let dragStart = { x: 0, y: 0 };
  let lastMousePos = { x: 0, y: 0 };

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    if (!panOffset.x && !panOffset.y) {
      panOffset.x = canvas.width / 2;
      panOffset.y = canvas.height / 2;
    }
    draw();
  }

  // --- Drawing Logic ---
  function draw() {
    // ... (clear canvas)
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!treeData || !activeTree) {
      // ... (show message)
      return;
    }

    ctx.save();
    ctx.translate(panOffset.x, panOffset.y);
    ctx.scale(scale, scale);

    const { nodes, groups, constants } = treeData;
    const { orbitRadii } = constants;

    // Draw connections
    ctx.strokeStyle = 'rgba(100, 100, 100, 0.5)'; // Unallocated connection color
    ctx.lineWidth = 10;
    for (const node of Object.values(nodes)) {
      for (const neighborId of node.out) {
        const neighbor = nodes[neighborId];
        if (node.group === neighbor.group && node.orbit === neighbor.orbit) {
          // Arc connection
          const group = groups[node.group];
          const radius = orbitRadii[node.orbit];
          ctx.beginPath();
          ctx.arc(
            group.x,
            group.y,
            radius,
            (node.angle - 90) * (Math.PI / 180),
            (neighbor.angle - 90) * (Math.PI / 180),
            node.angle > neighbor.angle
          );
          ctx.stroke();
        } else {
          // Line connection
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(neighbor.x, neighbor.y);
          ctx.stroke();
        }
      }
    }

    // Draw allocated connections
    ctx.strokeStyle = '#ffd700'; // Allocated connection color
    ctx.lineWidth = 15;
    for (const nodeId of allocatedNodes) {
      const node = nodes[nodeId];
      if (!node) continue;
      for (const neighborId of node.out) {
        if (allocatedNodes.has(String(neighborId))) {
          const neighbor = nodes[neighborId];
          if (node.group === neighbor.group && node.orbit === neighbor.orbit) {
            // Arc connection
            const group = groups[node.group];
            const radius = orbitRadii[node.orbit];
            ctx.beginPath();
            ctx.arc(
              group.x,
              group.y,
              radius,
              (node.angle - 90) * (Math.PI / 180),
              (neighbor.angle - 90) * (Math.PI / 180),
              node.angle > neighbor.angle
            );
            ctx.stroke();
          } else {
            // Line connection
            ctx.beginPath();
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(neighbor.x, neighbor.y);
            ctx.stroke();
          }
        }
      }
    }

    // Draw nodes
    for (const node of Object.values(nodes)) {
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      if (allocatedNodes.has(String(node.id))) {
        ctx.fillStyle = '#ffd700'; // Allocated node color
      } else {
        ctx.fillStyle = '#666'; // Unallocated node color
      }
      ctx.fill();
    }

    ctx.restore();
  }

  // --- Event Handlers ---
  loadPobButton.addEventListener('click', async () => {
    const pobString = pobInput.value.trim();
    if (!pobString) return;

    pobData = await window.electronAPI.parsePoB(pobString);
    if (!pobData || !pobData.PathOfBuilding || !pobData.PathOfBuilding.Tree) {
      alert('Invalid PoB data!');
      return;
    }

    // Find the active spec
    const activeSpec = pobData.PathOfBuilding.Tree.Spec.find(
      (s) => s['@_title'] === pobData.PathOfBuilding.Build['@_treeVersion']
    );

    if (!activeSpec) {
      alert('Could not find the active tree in the PoB data.');
      return;
    }

    activeTree = activeSpec;
    allocatedNodes = new Set(activeTree.nodes.split(','));

    const treeVersion = activeTree['@_treeVersion'];
    const poeVersion = treeVersion.includes('3_') ? '' : '2'; // Simple check for PoE2

    treeData = await window.electronAPI.getTreeData(treeVersion, poeVersion);
    if (!treeData) {
      alert('Failed to load skill tree data.');
      return;
    }

    // Pre-calculate node positions for rendering
    for (const node of Object.values(treeData.nodes)) {
      const group = treeData.groups[node.group];
      const radius = treeData.constants.orbitRadii[node.orbit];
      const skillsPerOrbit = treeData.constants.skillsPerOrbit[node.orbit];
      const angle = (360 / skillsPerOrbit) * node.orbitIndex;
      node.x = group.x + radius * Math.sin((angle * Math.PI) / 180);
      node.y = group.y - radius * Math.cos((angle * Math.PI) / 180);
      node.angle = angle;
      // Define radius for drawing based on type
      if (node.isKeystone) node.radius = 40;
      else if (node.isNotable) node.radius = 30;
      else if (node.isMastery) node.radius = 25;
      else node.radius = 20;
    }


    draw();
  });

  // ... (panning and zooming handlers remain the same)
  // --- IPC from Main ---
  window.electronAPI.onSetInteractive((interactive) => {
    isInteractive = interactive;
    // Visually indicate the mode
    const controls = document.getElementById('controls');
    if (isInteractive) {
      controls.style.display = 'block';
      document.body.style.border = '2px solid #00ffff';
    } else {
      controls.style.display = 'none';
      document.body.style.border = 'none';
    }
  });

  window.electronAPI.onMouseDrag((delta) => {
    if (!isInteractive) {
      panOffset.x += delta.x;
      panOffset.y += delta.y;
      draw();
    }
  });

  // Panning handlers (only active in interactive mode)
  canvas.addEventListener('mousedown', (e) => {
    if (!isInteractive) return;
    isDragging = true;
    dragStart.x = e.clientX - panOffset.x;
    dragStart.y = e.clientY - panOffset.y;
  });

  canvas.addEventListener('mouseup', () => {
    if (!isInteractive) return;
    isDragging = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    if (isInteractive && isDragging) {
      panOffset.x = e.clientX - dragStart.x;
      panOffset.y = e.clientY - dragStart.y;
      draw();
    }
  });

  // Zooming handler
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomIntensity = 0.1;
    const scroll = e.deltaY < 0 ? 1 : -1;

    const mouseX = e.clientX - panOffset.x;
    const mouseY = e.clientY - panOffset.y;

    const newScale = scale * (1 + scroll * zoomIntensity);

    // Clamp zoom level
    const minScale = 0.02;
    const maxScale = 1.5;
    const clampedScale = Math.max(minScale, Math.min(maxScale, newScale));

    const scaleChange = clampedScale / scale;

    panOffset.x = e.clientX - mouseX * scaleChange;
    panOffset.y = e.clientY - mouseY * scaleChange;
    scale = clampedScale;

    draw();
  });

  // --- Initial Setup ---
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
});
