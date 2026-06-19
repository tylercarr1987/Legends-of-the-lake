export interface Profile {
  id: string;
  display_name: string | null;
  home_lat: number | null;
  home_lng: number | null;
  home_label: string | null;
  units: string;
  show_on_universal: boolean;
  created_at: string;
}
