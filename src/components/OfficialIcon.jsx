import React from "react";
import {
  FaHammer,
  FaWrench,
  FaBolt,
  FaStethoscope,
  FaBroom,
  FaPaintRoller,
  FaHome,
  FaBuilding,
  FaMagic,
  FaImage,
  FaBoxOpen,
  FaCog,
  FaMotorcycle,
  FaCar,
  FaTruck,
  FaSnowflake,
  FaFire,
  FaTint,
  FaCamera,
  FaGift,
  FaLeaf,
  FaTools,
  FaCut,
  FaSpa,
  FaUserTie,
  FaFemale,
  FaMale,
  FaStar,
  FaSoap,
  FaUtensils,
  FaBrush,
  FaBlender,
  FaFan,
  FaTshirt,
  FaCalendarAlt,
  FaShieldAlt,
  FaMapMarkerAlt,
  FaLayerGroup,
  FaPalette,
  FaPumpSoap,
  FaHandsWash,
} from "react-icons/fa";

const EMOJI_STRIP_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]+/gu;

/** Strip casual Unicode emojis from UI strings (including cached AI banner strings). */
export function stripEmoji(value) {
  if (typeof value !== "string") return value;
  return value.replace(EMOJI_STRIP_RE, "").replace(/\s{2,}/g, " ").trim();
}

const SERVICE_ICON_MAP = {
  carpentry: FaHammer,
  carpenter: FaHammer,
  plumbing: FaWrench,
  plumber: FaWrench,
  electrical: FaBolt,
  electrician: FaBolt,
  doctors: FaStethoscope,
  doctor: FaStethoscope,
  medical: FaStethoscope,
  beauty: FaSpa,
  salon: FaCut,
  spa: FaSpa,
  men: FaMale,
  women: FaFemale,
  men_haircut: FaCut,
  haircut: FaCut,
  men_beard: FaCut,
  beard: FaCut,
  men_grooming: FaUserTie,
  grooming: FaUserTie,
  men_spa: FaSpa,
  women_hairstyling: FaCut,
  hairstyling: FaCut,
  women_threading: FaBrush,
  threading: FaBrush,
  women_facials: FaSpa,
  facials: FaSpa,
  women_nails: FaBrush,
  nails: FaBrush,
  women_manicure: FaHandsWash,
  manicure: FaHandsWash,
  cleaning: FaBroom,
  floor_cleaning: FaBroom,
  utensils_cleaning: FaUtensils,
  house_cleaning: FaHome,
  painting: FaPaintRoller,
  painter: FaPaintRoller,
  putty_coating: FaLayerGroup,
  interior_painting: FaHome,
  exterior_painting: FaBuilding,
  texture_finishers: FaPalette,
  wallpaper_install: FaImage,
  wood_polishing: FaMagic,
  packers: FaBoxOpen,
  movers: FaBoxOpen,
  mechanical: FaCog,
  mechanic: FaCog,
  two_wheeler: FaMotorcycle,
  bike: FaMotorcycle,
  four_wheeler: FaCar,
  car: FaCar,
  heavy_others: FaTruck,
  auto_cleaning: FaCar,
  bike_wash: FaMotorcycle,
  car_wash: FaSoap,
  auto_cleaning_others: FaTruck,
  ac_repair: FaSnowflake,
  ac: FaSnowflake,
  washing_machine: FaTshirt,
  geyser: FaFire,
  grinder: FaFan,
  mixer: FaBlender,
  refrigerator: FaSnowflake,
  water_purifier: FaTint,
  events: FaCalendarAlt,
  photography: FaCamera,
  purohit: FaStar,
  decor: FaGift,
  mehandi: FaLeaf,
  makeup: FaPumpSoap,
  appliances: FaTools,
  cctv: FaShieldAlt,
  location: FaMapMarkerAlt,
};

function resolveIconComponent(raw) {
  const key = String(raw || "").toLowerCase().trim();
  if (!key) return FaTools;
  if (SERVICE_ICON_MAP[key]) return SERVICE_ICON_MAP[key];

  if (key.includes("carp")) return FaHammer;
  if (key.includes("plumb")) return FaWrench;
  if (key.includes("electr")) return FaBolt;
  if (key.includes("doc") || key.includes("medic")) return FaStethoscope;
  if (key.includes("floor") || (key.includes("clean") && !key.includes("car") && !key.includes("bike") && !key.includes("utensil"))) return FaBroom;
  if (key.includes("utensil")) return FaUtensils;
  if (key.includes("putty")) return FaLayerGroup;
  if (key.includes("interior")) return FaHome;
  if (key.includes("exterior")) return FaBuilding;
  if (key.includes("texture")) return FaPalette;
  if (key.includes("wallpaper")) return FaImage;
  if (key.includes("polish")) return FaMagic;
  if (key.includes("paint")) return FaPaintRoller;
  if (key.includes("pack") || key.includes("mover")) return FaBoxOpen;
  if (key.includes("bike") || key.includes("two-wheeler") || key.includes("two_wheeler")) return FaMotorcycle;
  if (key.includes("car wash") || key.includes("car_wash")) return FaSoap;
  if (key.includes("car") || key.includes("four-wheeler") || key.includes("four_wheeler")) return FaCar;
  if (key.includes("heavy") || key.includes("truck")) return FaTruck;
  if (key.includes("mech")) return FaCog;
  if (key.includes("washing")) return FaTshirt;
  if (key.includes("geyser")) return FaFire;
  if (key.includes("grinder")) return FaFan;
  if (key.includes("mixer")) return FaBlender;
  if (key.includes("fridge") || key.includes("refrigerator") || key.includes("ac")) return FaSnowflake;
  if (key.includes("purifier") || key.includes("water")) return FaTint;
  if (key.includes("photo")) return FaCamera;
  if (key.includes("purohit")) return FaStar;
  if (key.includes("decor")) return FaGift;
  if (key.includes("mehandi")) return FaLeaf;
  if (key.includes("makeup")) return FaPumpSoap;
  if (key.includes("hair") || key.includes("beard") || key.includes("salon")) return FaCut;
  if (key.includes("groom")) return FaUserTie;
  if (key.includes("manicure") || key.includes("pedicure")) return FaHandsWash;
  if (key.includes("nail") || key.includes("thread")) return FaBrush;
  if (key.includes("spa") || key.includes("beauty") || key.includes("facial")) return FaSpa;
  if (key.includes("event")) return FaCalendarAlt;
  if (key.includes("cctv") || key.includes("security")) return FaShieldAlt;
  return FaTools;
}

export function ServiceIcon({ name, id, size = 18, style, className }) {
  const Icon = resolveIconComponent(id || name);
  return (
    <Icon
      aria-hidden="true"
      className={className}
      style={{ width: size, height: size, flexShrink: 0, display: "inline-block", ...style }}
    />
  );
}

export default ServiceIcon;
