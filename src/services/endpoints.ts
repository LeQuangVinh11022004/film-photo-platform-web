export const endpoints = {
  auth: {
    login: "/auth/login",
    register: "/auth/register",
    registerPhotographer: "/auth/register/photographer",
    registerProvider: "/auth/register/provider",
  },
  account: {
    me: "/account/me",
    avatar: "/account/me/avatar",
  },
  creativeSpaces: "/creative-spaces",
  equipment: "/equipment",
  reservations: "/reservations",
  packages: "/packages",
  users: "/users",
  reports: "/reports",
  admin: {
    auth: {
      login: "/auth/login",
    },
    dashboard: "/admin/dashboard",
    bookings: "/admin/bookings",
    providers: "/admin/providers",
    users: "/admin/users",
    spaces: "/admin/spaces",
  },
  provider: {
    account: "/provider/account",
    dashboard: "/provider/dashboard",
    spaces: "/provider/spaces",
    equipment: "/provider/equipment",
    chemicals: "/provider/chemicals",
    maintenance: "/provider/maintenance",
    services: "/provider/services",
    servicePackages: "/provider/service-packages",
    bookings: "/provider/bookings",
  },
} as const;
