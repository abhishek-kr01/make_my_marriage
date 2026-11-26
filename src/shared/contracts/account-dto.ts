type UserDTO = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
};

export type MeDTO = {
  user: UserDTO;
  membership: null | {
    id: string;
    weddingId: string;
    role: "ADMIN" | "MANAGER";
    weddingTitle: string;
  };
  platformOperator: boolean;
};
