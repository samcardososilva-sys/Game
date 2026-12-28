shader_type spatial;
render_mode unshaded, cull_back;

// Giroflex Emissivo Mobile — zero custo de luz dinâmica ou shadow map extra.
uniform vec3 color_left : source_color = vec3(1.0, 0.16, 0.14);
uniform vec3 color_right : source_color = vec3(0.14, 0.58, 1.0);
uniform float flash_hz : hint_range(1.0, 12.0) = 6.5;
uniform float active : hint_range(0.0, 1.0) = 1.0;

void fragment() {
	float side = step(0.5, UV.x);
	float strobe = step(0.0, sin(TIME * flash_hz * 6.28318 + side * 3.14159));
	vec3 base_col = mix(color_left, color_right, side);
	float energy = mix(0.15, 3.2, strobe) * active;
	ALBEDO = base_col * energy;
}
