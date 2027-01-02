import type {
  ApplicationStatus,
  EmploymentType,
  JobStatus,
  JobType,
  SwipeDirection,
  UserRole,
} from "./enums";
import type {
  AppUser,
  CatalogueJob,
  AdminJob,
  AdminJobCounts,
  AdminSourceInventory,
  AdminDuplicate,
  Application,
  EmployerProfile,
  JobApplicantDetail,
  JobFeedItem,
  JobPosting,
  JobSwipe,
  SavedExternalJob,
  SavedExternalJobDetail,
  SeekerApplicationDetail,
  SeekerProfile,
} from "./models";

/**
 * Typed schema for `supabase-js`. Hand-authored to match
 * `supabase/migrations/*` so the client is typed without requiring a running
 * database. Once your project is live you can regenerate the canonical version
 * with `npm run db:types` and swap this import for the generated file.
 */

type DbRow<T> = { [K in keyof T]: T[K] };

type Timestamps = "created_at" | "updated_at";

export interface Database {
  public: {
    Tables: {
      users: {
        Row: DbRow<AppUser>;
        Insert: Omit<AppUser, Timestamps | "onboarding_completed"> &
          Partial<Pick<AppUser, Timestamps | "onboarding_completed">>;
        Update: Partial<AppUser>;
        Relationships: [];
      };
      seeker_profiles: {
        Row: DbRow<SeekerProfile>;
        Insert: Pick<SeekerProfile, "user_id"> &
          Partial<Omit<SeekerProfile, "user_id">>;
        Update: Partial<SeekerProfile>;
        Relationships: [];
      };
      employer_profiles: {
        Row: DbRow<EmployerProfile>;
        Insert: Pick<EmployerProfile, "user_id" | "company_name"> &
          Partial<Omit<EmployerProfile, "user_id" | "company_name">>;
        Update: Partial<EmployerProfile>;
        Relationships: [];
      };
      job_postings: {
        Row: DbRow<JobPosting>;
        Insert: Omit<
          JobPosting,
          "id" | Timestamps | "published_at" | "salary_currency" | "source" |
          "external_id" | "external_url" | "company_name" | "company_logo_url"
        > &
          Partial<
            Pick<
              JobPosting,
              "id" | Timestamps | "published_at" | "salary_currency" | "source" |
          "external_id" | "external_url" | "company_name" | "company_logo_url"
            >
          >;
        Update: Partial<JobPosting>;
        Relationships: [];
      };
      applications: {
        Row: DbRow<Application>;
        Insert: Pick<Application, "job_id" | "seeker_id"> &
          Partial<Omit<Application, "job_id" | "seeker_id">>;
        Update: Partial<Application>;
        Relationships: [{ foreignKeyName: "applications_job_id_fkey"; columns: ["job_id"]; isOneToOne: false; referencedRelation: "job_postings"; referencedColumns: ["id"] }];
      };
      saved_external_jobs: {
        Row: DbRow<SavedExternalJob>;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      job_swipes: {
        Row: DbRow<JobSwipe>;
        Insert: Pick<JobSwipe, "seeker_id" | "job_id" | "direction"> &
          Partial<Pick<JobSwipe, "id" | "created_at">>;
        Update: Partial<JobSwipe>;
        Relationships: [];
      };
    };
    Views: {
      saved_external_job_details: {
        Row: DbRow<SavedExternalJobDetail>;
        Relationships: [];
      };
      seeker_application_details: {
        Row: DbRow<SeekerApplicationDetail>;
        Relationships: [];
      };
      job_applicant_details: {
        Row: DbRow<JobApplicantDetail>;
        Relationships: [];
      };
    };
    Functions: {
      get_beta_analytics_consent: { Args: Record<string, never>; Returns: boolean | null };
      set_beta_analytics_consent: { Args: { p_enabled: boolean }; Returns: undefined };
      record_beta_event: { Args: { p_event: string }; Returns: boolean };
      submit_beta_feedback: { Args: { p_kind: string; p_body: string; p_job_id?: string | null }; Returns: undefined };
      submit_beta_job_suggestion: { Args: { p_title: string; p_company: string; p_url: string }; Returns: undefined };
      admin_beta_metrics: { Args: Record<string, never>; Returns: { accounts:number; opt_in_accounts:number; active_7d:number; searches_7d:number; zero_7d:number; views_7d:number; external_clicks_7d:number; saves_7d:number; applications_7d:number; open_feedback:number; pending_suggestions:number }[] };
      admin_list_beta_feedback: { Args: Record<string, never>; Returns: {id:string; kind:string; job_id:string|null; body:string; created_at:string}[] };
      admin_list_beta_suggestions: { Args: Record<string, never>; Returns: {id:string; title:string; company:string; url:string; created_at:string}[] };
      admin_resolve_beta_feedback: { Args: {p_id:string}; Returns: undefined };
      admin_resolve_beta_suggestion: { Args: {p_id:string; p_resolution:string}; Returns: undefined };
      search_published_jobs: { Args: { p_query: string; p_employment: string; p_workplace: string; p_location: string; p_offset: number }; Returns: DbRow<CatalogueJob>[] };
      admin_add_singapore_job: { Args: { p_title: string; p_company: string; p_url: string; p_description: string; p_employment: EmploymentType; p_workplace: JobType; p_location: string; p_industry: string }; Returns: string };
      is_job_admin: { Args: Record<string, never>; Returns: boolean };
      admin_list_jobs: { Args: { p_status: JobStatus; p_search: string; p_offset: number }; Returns: DbRow<AdminJob>[] };
      admin_source_inventory: { Args: Record<string, never>; Returns: DbRow<AdminSourceInventory>[] };
      admin_possible_duplicates: { Args: { p_job_id: string }; Returns: DbRow<AdminDuplicate>[] };
      admin_job_counts: { Args: Record<string, never>; Returns: DbRow<AdminJobCounts>[] };
      admin_moderate_job: { Args: { p_job_id: string; p_expected_updated_at: string; p_action: "approve" | "reject" | "close" | "recheck"; p_confirmed: boolean; p_reason: string }; Returns: JobStatus };

      get_job_feed: {
        Args: { p_limit?: number; p_exclude?: string[] };
        Returns: DbRow<JobFeedItem>[];
      };
      apply_to_job: {
        Args: { p_job_id: string; p_cover_note?: string | null };
        Returns: DbRow<Application>;
      };
      save_external_job: {
        Args: { p_job_id: string };
        Returns: DbRow<SavedExternalJob>;
      };
      set_external_application_reported: {
        Args: { p_job_id: string; p_applied: boolean };
        Returns: DbRow<SavedExternalJob>;
      };
      close_stale_external_jobs: {
        Args: Record<string, never>;
        Returns: DbRow<number>;
      };
    };
    Enums: {
      user_role: UserRole;
      job_type: JobType;
      employment_type: EmploymentType;
      job_status: JobStatus;
      application_status: ApplicationStatus;
      swipe_direction: SwipeDirection;
    };
    CompositeTypes: Record<never, never>;
  };
}

/** Convenience aliases so app code doesn't repeat the deep generic paths. */
export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type InsertTable<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type UpdateTable<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
