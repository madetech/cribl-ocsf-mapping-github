export const ENTRY_PIPELINE = 'github_audit_ocsf';

export const CLASS_PIPELINES: Record<number, string> = {
  3002: 'github_audit_ocsf_authentication',
  3004: 'github_audit_ocsf_entity_management',
  3005: 'github_audit_ocsf_user_access',
  3006: 'github_audit_ocsf_group_management',
  3007: 'github_audit_ocsf_user_management',
  3008: 'github_audit_ocsf_role_management',
};

export const FALLBACK_CLASS_UID = 3004;
