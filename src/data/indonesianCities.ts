import type { IndonesianCityPreset } from "@/types/prayer";

export const INDONESIAN_CITIES: IndonesianCityPreset[] = [
  {
    id: "banda-aceh",
    name: "Banda Aceh",
    province: "Aceh",
    lat: 5.5483,
    lng: 95.3238,
  },
  {
    id: "medan",
    name: "Medan",
    province: "Sumatera Utara",
    lat: 3.5952,
    lng: 98.6722,
  },
  {
    id: "padang",
    name: "Padang",
    province: "Sumatera Barat",
    lat: -0.9471,
    lng: 100.4172,
  },
  {
    id: "palembang",
    name: "Palembang",
    province: "Sumatera Selatan",
    lat: -2.9761,
    lng: 104.7754,
  },
  {
    id: "jakarta",
    name: "Jakarta",
    province: "DKI Jakarta",
    lat: -6.2088,
    lng: 106.8456,
  },
  {
    id: "bandung",
    name: "Bandung",
    province: "Jawa Barat",
    lat: -6.9175,
    lng: 107.6191,
  },
  {
    id: "semarang",
    name: "Semarang",
    province: "Jawa Tengah",
    lat: -6.9667,
    lng: 110.4167,
  },
  {
    id: "yogyakarta",
    name: "Yogyakarta",
    province: "DI Yogyakarta",
    lat: -7.7956,
    lng: 110.3695,
  },
  {
    id: "surabaya",
    name: "Surabaya",
    province: "Jawa Timur",
    lat: -7.2575,
    lng: 112.7521,
  },
  {
    id: "denpasar",
    name: "Denpasar",
    province: "Bali",
    lat: -8.6705,
    lng: 115.2126,
  },
  {
    id: "balikpapan",
    name: "Balikpapan",
    province: "Kalimantan Timur",
    lat: -1.2379,
    lng: 116.8529,
  },
  {
    id: "makassar",
    name: "Makassar",
    province: "Sulawesi Selatan",
    lat: -5.1477,
    lng: 119.4327,
  },
  {
    id: "manado",
    name: "Manado",
    province: "Sulawesi Utara",
    lat: 1.4748,
    lng: 124.8421,
  },
  {
    id: "jayapura",
    name: "Jayapura",
    province: "Papua",
    lat: -2.5916,
    lng: 140.669,
  },
];

export const DEFAULT_QIBLA_CITY: IndonesianCityPreset =
  INDONESIAN_CITIES.find((city) => city.id === "jakarta") ?? INDONESIAN_CITIES[0];
