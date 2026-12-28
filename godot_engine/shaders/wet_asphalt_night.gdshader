shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, specular_schlick_ggx;

// Protocolo Cinza — Asfalto Molhado Noturno Otimizado para Mobile (Vulkan/GLES3)
// Zero SSR pesado: usa máscara de poças + ORM empacotado + ReflectionProbe estática.

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap;
uniform sampler2D orm_tex : hint_default_white, filter_linear_mipmap; // R=AO, G=Roughness, B=Metallic
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap;
uniform float wetness : hint_range(0.0, 1.0) = 0.72;
uniform float rain_ripple_speed : hint_range(0.5, 6.0) = 2.6;
uniform vec2 uv_scale = vec2(8.0, 8.0);
uniform vec3 siren_red_color : source_color = vec3(1.0, 0.14, 0.12);
uniform vec3 siren_blue_color : source_color = vec3(0.12, 0.56, 1.0);
uniform float siren_intensity : hint_range(0.0, 2.0) = 0.0;

void fragment() {
	vec2 uv = UV * uv_scale;
	vec3 base = texture(albedo_tex, uv).rgb;
	vec3 orm = texture(orm_tex, uv).rgb;
	vec3 nrm = texture(normal_tex, uv).rgb;

	// Máscara procedural leve para poças sem sampler extra
	float puddle = smoothstep(0.35, 0.68, orm.g) * wetness;
	float ripple = sin((uv.x * 18.0 + TIME * rain_ripple_speed)) * cos((uv.y * 18.0 - TIME * rain_ripple_speed * 0.8));
	float micro_rough = clamp(mix(orm.g, 0.08 + ripple * 0.015, puddle), 0.06, 0.92);

	// Reflexo emissivo barato de giroflex no asfalto molhado (substitui OmniLights com sombra)
	float pulse = step(0.0, sin(TIME * 9.0));
	vec3 siren_bounce = mix(siren_blue_color, siren_red_color, pulse) * puddle * siren_intensity * 0.35;

	ALBEDO = base * mix(1.0, 0.68, puddle);
	AO = orm.r;
	ROUGHNESS = micro_rough;
	METALLIC = orm.b * 0.25;
	NORMAL_MAP = nrm;
	EMISSION = siren_bounce;
}
