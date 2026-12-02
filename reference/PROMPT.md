# STARFALL — original design brief

The brief below was the starting point for this project. It is reproduced verbatim.
The concept image it refers to is kept alongside it as [`concept.webp`](concept.webp).

---

STARFALL — An Interactive Christmas Tree
Design and build an exceptionally beautiful, cinematic, gesture-controlled 3D Christmas tree experience, using the provided concept image as the primary visual reference.
This should be an immersive and interactive digital artwork rather than a conventional website or a technical demonstration. Prioritize artistic quality, visual sophistication, natural interaction, and a sense of wonder and discovery.
1. Visual Direction
Create a realistic, lush, richly detailed Christmas tree with natural branches, dense pine needles, organic silhouettes, and convincing three-dimensional depth.
Decorate the tree with:

* Beautifully wrapped mystery gift boxes of different sizes.
* Delicate spherical ornaments with glass, metallic, pearl, and frosted materials.
* Warm golden fairy lights and carefully balanced colorful lights.
* Refined decorative pendants and miniature ornaments.
* A magnificent, luminous star at the top.

Surround the tree with a deep-blue cosmic environment, flowing golden stardust, subtle nebula clouds, floating particles, and delicate snowfall.
Use cinematic lighting, physically convincing materials, realistic reflections, volumetric lighting, soft bloom, atmospheric depth, and tasteful depth of field.
The visual language should feel magical, elegant, sophisticated, and luxurious without becoming visually cluttered or excessively bright.
Do not substitute the tree with a simple cone, flat billboard, or generic particle silhouette. It must look beautiful and convincing when viewed from every angle, including close-up views.
The beauty of the Christmas tree is the highest priority of this project.
2. Gesture-Based Interaction
Use real-time webcam-based hand tracking as the primary interaction method. The entire experience should be navigable through natural hand gestures without requiring a mouse or keyboard.
Swipe to Rotate
Allow the user to rotate the Christmas tree by swiping their hand horizontally.

* Swipe left to rotate the tree in one direction.
* Swipe right to rotate it in the opposite direction.
* The rotation should respond naturally to the direction and speed of the gesture.
* Apply smooth acceleration, momentum, inertia, and damping.
* When the user stops interacting, the tree should gradually slow down, allowing precise observation and selection.

The ornaments, lighting, reflections, and surrounding stardust should respond naturally to the rotation.
Point and Select
Track the user's index finger to create an elegant, unobtrusive spatial cursor.
When the user points toward an interactive ornament or mystery gift box:

* The targeted object should subtly illuminate.
* A delicate outline, halo, or particle effect should indicate that it is selectable.
* The user can perform a pinch gesture or another reliable confirmation gesture to select it.

Ensure accurate 3D object selection, including correct depth handling and occlusion. Objects hidden behind the tree should not be accidentally selected.
Discover and Open Mystery Gifts
When an interactive decoration is selected, create a visually satisfying reveal animation.
For example, a gift box could gently detach from its branch, float toward the viewer, untie its ribbon, open its lid, and release a delicate burst of golden stardust.
Different ornament types can have their own distinctive reveal animations. Feel free to invent more creative and visually compelling interactions.
The reveal should then transition naturally into a beautifully designed information card.
3. Interactive Information Cards
Each interactive ornament or mystery gift should be associated with its own content card.
Every card should contain:

* A title.
* A high-quality image in the upper section.
* A detailed explanation or description beneath the image.
* A clear, gesture-accessible way to close the card.

Explore available local project files and image resources, or source suitable images from the internet when access is available. Select visually compelling and meaningful content rather than generic placeholders. Store the selected assets locally whenever possible to ensure reliable playback.
Design the cards as elegant editorial compositions, with refined typography, generous spacing, carefully arranged images, and a visual identity consistent with the Christmas tree.
Avoid conventional website pop-ups, excessive glassmorphism, generic dashboard interfaces, or distracting decorative elements.
While a card is open, gently suspend tree rotation and reduce competing visual activity. The surrounding scene should remain alive through subtle ambient animation.
Allow the user to dismiss the card through a simple hand gesture. Once dismissed, smoothly return to the previous viewing angle and restore gesture-controlled rotation.
The complete interaction cycle should feel seamless:
Rotate → Discover → Point → Select → Reveal → Explore → Close → Continue Rotating
4. Additional Gesture Controls
You may introduce additional gesture interactions where they genuinely improve the experience:

* Two-handed expansion or contraction to zoom in and out.
* A closed fist to dismiss an open card.
* An upward gesture to activate the star at the top of the tree.
* A special two-handed gesture to trigger a spectacular Christmas finale.

Design your own gesture vocabulary if you discover a more intuitive or reliable approach.
Implement gesture smoothing, confidence thresholds, intentional activation, cooldown intervals, and clear interaction states to prevent accidental selections, jitter, and conflicting gestures.
Prioritize usability over the number of supported gestures.
5. Cinematic Animation and Atmosphere
Create a memorable opening sequence in which the Christmas tree emerges from darkness, accompanied by gathering stardust, gradually illuminated branches, flowing golden light, and the final ignition of the star at its summit.
Even without user input, the environment should remain subtly alive:

* Golden stardust orbiting the tree.
* Fairy lights gently shimmering.
* Delicate snowfall drifting through space.
* Natural, subtle branch movement.
* Ornaments gently swaying.
* Slowly evolving nebula clouds.
* Dynamic reflections across decorative surfaces.

Consider creating a spectacular finale in which the entire tree becomes illuminated, ornaments glow in sequence, golden light travels upward through the branches, and the surrounding galaxy transforms into a breathtaking celestial spectacle.
All animations should feel intentional, physically coherent, and artistically directed. Avoid random effects or excessive visual noise.
6. Technical Implementation
You have full creative and technical freedom to choose the most suitable technologies, including Three.js, WebGL, GLSL, custom shaders, GPU particle systems, GSAP, MediaPipe Hand Landmarker, or other appropriate frameworks and libraries.
Build a complete, functional browser-based application.
Ensure:

* Stable real-time hand tracking.
* Responsive and accurate gesture recognition.
* Smooth state transitions and animation blending.
* High-quality 3D rendering.
* Optimized geometry, materials, lighting, and particle systems.
* Proper camera permissions and initialization.
* Fullscreen presentation mode.
* Minimal, unobtrusive interface elements.
* Mouse and touch fallback controls.
* An automatic demonstration mode when a webcam is unavailable.

Keep the webcam preview hidden by default. The Christmas tree should remain the primary visual focus.
Organize the interactive content so that images, titles, descriptions, ornaments, and their associated animations can be easily replaced or expanded later.
Do not stop after building a basic prototype. Run the application, test the interaction logic, inspect actual rendered screenshots, evaluate the visual quality, identify weaknesses, and iteratively refine the experience.
7. Creative Ambition
Imagine a luxury Christmas installation combining cinematic visual effects, interactive digital art, realistic 3D craftsmanship, and the excitement of discovering hidden gifts.
The user should feel as though they are standing in front of a magnificent Christmas tree suspended within a living galaxy, exploring its secrets using nothing but their hands.
Make the tree genuinely beautiful. Make every interaction feel magical. Make every discovery worth experiencing.
You are encouraged to go beyond these instructions wherever you see opportunities for stronger artistic direction, more imaginative animations, or better interaction design.
Do not merely satisfy the requirements.
Create something extraordinary.
Surprise me.
