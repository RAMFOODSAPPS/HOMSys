IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    CREATE TABLE [Roles] (
        [Id] int NOT NULL IDENTITY,
        [Name] nvarchar(450) NOT NULL,
        [Description] nvarchar(max) NULL,
        CONSTRAINT [PK_Roles] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    CREATE TABLE [Users] (
        [Id] int NOT NULL IDENTITY,
        [Username] nvarchar(450) NOT NULL,
        [Email] nvarchar(450) NOT NULL,
        [PasswordHash] nvarchar(max) NOT NULL,
        [FirstName] nvarchar(max) NOT NULL,
        [LastName] nvarchar(max) NOT NULL,
        [IsActive] bit NOT NULL,
        [MustChangePassword] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_Users] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    CREATE TABLE [RefreshTokens] (
        [Id] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [Token] nvarchar(max) NOT NULL,
        [ExpiresAt] datetime2 NOT NULL,
        [IsRevoked] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_RefreshTokens] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_RefreshTokens_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    CREATE TABLE [UserRoles] (
        [UserId] int NOT NULL,
        [RoleId] int NOT NULL,
        CONSTRAINT [PK_UserRoles] PRIMARY KEY ([UserId], [RoleId]),
        CONSTRAINT [FK_UserRoles_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_UserRoles_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Name') AND [object_id] = OBJECT_ID(N'[Roles]'))
        SET IDENTITY_INSERT [Roles] ON;
    EXEC(N'INSERT INTO [Roles] ([Id], [Description], [Name])
    VALUES (1, N''Full system access'', N''Admin'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Name') AND [object_id] = OBJECT_ID(N'[Roles]'))
        SET IDENTITY_INSERT [Roles] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'CreatedAt', N'Email', N'FirstName', N'IsActive', N'LastName', N'MustChangePassword', N'PasswordHash', N'UpdatedAt', N'Username') AND [object_id] = OBJECT_ID(N'[Users]'))
        SET IDENTITY_INSERT [Users] ON;
    EXEC(N'INSERT INTO [Users] ([Id], [CreatedAt], [Email], [FirstName], [IsActive], [LastName], [MustChangePassword], [PasswordHash], [UpdatedAt], [Username])
    VALUES (1, ''2026-01-01T00:00:00.0000000Z'', N''admin@homsys.local'', N''System'', CAST(1 AS bit), N''Administrator'', CAST(1 AS bit), N''$2a$11$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.'', NULL, N''admin'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'CreatedAt', N'Email', N'FirstName', N'IsActive', N'LastName', N'MustChangePassword', N'PasswordHash', N'UpdatedAt', N'Username') AND [object_id] = OBJECT_ID(N'[Users]'))
        SET IDENTITY_INSERT [Users] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'RoleId', N'UserId') AND [object_id] = OBJECT_ID(N'[UserRoles]'))
        SET IDENTITY_INSERT [UserRoles] ON;
    EXEC(N'INSERT INTO [UserRoles] ([RoleId], [UserId])
    VALUES (1, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'RoleId', N'UserId') AND [object_id] = OBJECT_ID(N'[UserRoles]'))
        SET IDENTITY_INSERT [UserRoles] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_RefreshTokens_UserId] ON [RefreshTokens] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Roles_Name] ON [Roles] ([Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_UserRoles_RoleId] ON [UserRoles] ([RoleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Users_Email] ON [Users] ([Email]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Users_Username] ON [Users] ([Username]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705110945_InitialCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260705110945_InitialCreate', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705111123_FixSeedPasswordHash'
)
BEGIN
    EXEC(N'UPDATE [Users] SET [PasswordHash] = N''$2a$11$HWPtG2hulzuprKTyJrT/cOhS/k.aBx.7jJZJaRYwwVkbs5D5IUvAq''
    WHERE [Id] = 1;
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705111123_FixSeedPasswordHash'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260705111123_FixSeedPasswordHash', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705150047_AddPermissions'
)
BEGIN
    CREATE TABLE [Permissions] (
        [Id] int NOT NULL IDENTITY,
        [Key] nvarchar(450) NOT NULL,
        [Name] nvarchar(max) NOT NULL,
        [Description] nvarchar(max) NULL,
        CONSTRAINT [PK_Permissions] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705150047_AddPermissions'
)
BEGIN
    CREATE TABLE [RolePermissions] (
        [RoleId] int NOT NULL,
        [PermissionId] int NOT NULL,
        CONSTRAINT [PK_RolePermissions] PRIMARY KEY ([RoleId], [PermissionId]),
        CONSTRAINT [FK_RolePermissions_Permissions_PermissionId] FOREIGN KEY ([PermissionId]) REFERENCES [Permissions] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_RolePermissions_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705150047_AddPermissions'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (1, N''Create, edit, and delete users'', N''users'', N''User Management''),
    (2, N''Create, edit, and delete roles'', N''roles'', N''Role Management''),
    (3, N''Configure role-based access to pages'', N''authorization'', N''Authorization Management'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705150047_AddPermissions'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (1, 1),
    (2, 1),
    (3, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705150047_AddPermissions'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Permissions_Key] ON [Permissions] ([Key]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705150047_AddPermissions'
)
BEGIN
    CREATE INDEX [IX_RolePermissions_PermissionId] ON [RolePermissions] ([PermissionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260705150047_AddPermissions'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260705150047_AddPermissions', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708044140_AddCompanies'
)
BEGIN
    CREATE TABLE [Companies] (
        [Id] int NOT NULL IDENTITY,
        [Name] nvarchar(450) NOT NULL,
        [Code] nvarchar(450) NOT NULL,
        [Address] nvarchar(max) NOT NULL,
        [Phone] nvarchar(max) NOT NULL,
        [Email] nvarchar(max) NOT NULL,
        [ContactPerson] nvarchar(max) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_Companies] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708044140_AddCompanies'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (4, N''Create, edit, and delete companies'', N''companies'', N''Company Management'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708044140_AddCompanies'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (4, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708044140_AddCompanies'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Companies_Code] ON [Companies] ([Code]) WHERE [Code] != ''''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708044140_AddCompanies'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Companies_Name] ON [Companies] ([Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708044140_AddCompanies'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260708044140_AddCompanies', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708050951_AddDepartments'
)
BEGIN
    CREATE TABLE [Departments] (
        [Id] int NOT NULL IDENTITY,
        [Name] nvarchar(450) NOT NULL,
        [Code] nvarchar(450) NOT NULL,
        [Description] nvarchar(max) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        [CompanyId] int NOT NULL,
        CONSTRAINT [PK_Departments] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Departments_Companies_CompanyId] FOREIGN KEY ([CompanyId]) REFERENCES [Companies] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708050951_AddDepartments'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (5, N''Create, edit, and delete departments'', N''departments'', N''Department Management'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708050951_AddDepartments'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (5, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708050951_AddDepartments'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Departments_CompanyId_Code] ON [Departments] ([CompanyId], [Code]) WHERE [Code] != ''''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708050951_AddDepartments'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Departments_CompanyId_Name] ON [Departments] ([CompanyId], [Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708050951_AddDepartments'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260708050951_AddDepartments', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708103100_AddSites'
)
BEGIN
    CREATE TABLE [Sites] (
        [Id] int NOT NULL IDENTITY,
        [Name] nvarchar(450) NOT NULL,
        [Code] nvarchar(450) NOT NULL,
        [Address] nvarchar(max) NOT NULL,
        [Phone] nvarchar(max) NOT NULL,
        [ContactPerson] nvarchar(max) NOT NULL,
        [Description] nvarchar(max) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        [CompanyId] int NOT NULL,
        CONSTRAINT [PK_Sites] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Sites_Companies_CompanyId] FOREIGN KEY ([CompanyId]) REFERENCES [Companies] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708103100_AddSites'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (6, N''Create, edit, and delete sites'', N''sites'', N''Site Management'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708103100_AddSites'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (6, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708103100_AddSites'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Sites_CompanyId_Code] ON [Sites] ([CompanyId], [Code]) WHERE [Code] != ''''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708103100_AddSites'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Sites_CompanyId_Name] ON [Sites] ([CompanyId], [Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260708103100_AddSites'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260708103100_AddSites', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709003358_AddSiteAuditFields'
)
BEGIN
    ALTER TABLE [Sites] ADD [CreatedBy] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709003358_AddSiteAuditFields'
)
BEGIN
    ALTER TABLE [Sites] ADD [UpdatedBy] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709003358_AddSiteAuditFields'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260709003358_AddSiteAuditFields', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    ALTER TABLE [Users] ADD [CompanyId] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    ALTER TABLE [Users] ADD [DepartmentId] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    ALTER TABLE [Users] ADD [SiteId] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    CREATE TABLE [SiteTypes] (
        [Id] int NOT NULL IDENTITY,
        [Name] nvarchar(450) NOT NULL,
        [Code] nvarchar(450) NOT NULL,
        [Description] nvarchar(max) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_SiteTypes] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (7, N''Create, edit, and delete site types'', N''site-types'', N''Site Type Management'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    EXEC(N'UPDATE [Users] SET [CompanyId] = NULL, [DepartmentId] = NULL, [SiteId] = NULL
    WHERE [Id] = 1;
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (7, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    CREATE INDEX [IX_Users_CompanyId] ON [Users] ([CompanyId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    CREATE INDEX [IX_Users_DepartmentId] ON [Users] ([DepartmentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    CREATE INDEX [IX_Users_SiteId] ON [Users] ([SiteId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_SiteTypes_Code] ON [SiteTypes] ([Code]) WHERE [Code] != ''''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    CREATE UNIQUE INDEX [IX_SiteTypes_Name] ON [SiteTypes] ([Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    ALTER TABLE [Users] ADD CONSTRAINT [FK_Users_Companies_CompanyId] FOREIGN KEY ([CompanyId]) REFERENCES [Companies] ([Id]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    ALTER TABLE [Users] ADD CONSTRAINT [FK_Users_Departments_DepartmentId] FOREIGN KEY ([DepartmentId]) REFERENCES [Departments] ([Id]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    ALTER TABLE [Users] ADD CONSTRAINT [FK_Users_Sites_SiteId] FOREIGN KEY ([SiteId]) REFERENCES [Sites] ([Id]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709015422_AddSiteTypes'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260709015422_AddSiteTypes', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709020617_AddSiteTypeFkToSite'
)
BEGIN
    ALTER TABLE [Sites] ADD [SiteTypeId] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709020617_AddSiteTypeFkToSite'
)
BEGIN
    CREATE INDEX [IX_Sites_SiteTypeId] ON [Sites] ([SiteTypeId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709020617_AddSiteTypeFkToSite'
)
BEGIN
    ALTER TABLE [Sites] ADD CONSTRAINT [FK_Sites_SiteTypes_SiteTypeId] FOREIGN KEY ([SiteTypeId]) REFERENCES [SiteTypes] ([Id]) ON DELETE SET NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709020617_AddSiteTypeFkToSite'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260709020617_AddSiteTypeFkToSite', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Users] ADD [CreatedBy] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Users] ADD [UpdatedBy] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [SiteTypes] ADD [CreatedBy] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [SiteTypes] ADD [UpdatedBy] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Roles] ADD [CreatedAt] datetime2 NOT NULL DEFAULT '0001-01-01T00:00:00.0000000';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Roles] ADD [CreatedBy] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Roles] ADD [UpdatedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Roles] ADD [UpdatedBy] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Departments] ADD [CreatedBy] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Departments] ADD [UpdatedBy] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Companies] ADD [CreatedBy] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    ALTER TABLE [Companies] ADD [UpdatedBy] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    EXEC(N'UPDATE [Roles] SET [CreatedAt] = ''2026-01-01T00:00:00.0000000Z'', [CreatedBy] = N'''', [UpdatedAt] = NULL, [UpdatedBy] = NULL
    WHERE [Id] = 1;
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    EXEC(N'UPDATE [Users] SET [CreatedBy] = N'''', [UpdatedBy] = NULL
    WHERE [Id] = 1;
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260709021901_AddAuditFieldsToAllEntities'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260709021901_AddAuditFieldsToAllEntities', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE TABLE [Customers] (
        [Id] int NOT NULL IDENTITY,
        [CustKey] nvarchar(7) NOT NULL,
        [CKey] nvarchar(5) NOT NULL,
        [CusName] nvarchar(50) NOT NULL,
        [AddrLn1] nvarchar(75) NOT NULL,
        [AddrLn2] nvarchar(75) NOT NULL,
        [DelAddrLn1] nvarchar(75) NOT NULL,
        [DelAddrLn2] nvarchar(75) NOT NULL,
        [DelArea] nvarchar(75) NOT NULL,
        [WhseNo] int NOT NULL,
        [CustWhse] int NOT NULL,
        [Salesman] int NOT NULL,
        [CsMan] nvarchar(4) NOT NULL,
        [Term] int NOT NULL,
        [TermDays] int NOT NULL,
        [CZone] nvarchar(4) NOT NULL,
        [VatId] nvarchar(1) NOT NULL,
        [Subd] nvarchar(20) NOT NULL,
        [Tpc] bit NOT NULL,
        [Offshore] bit NOT NULL,
        [ExBranch] bit NOT NULL,
        [CCode] int NOT NULL,
        [OldCCode] int NOT NULL,
        [IEffDate] date NULL,
        [BlockInv] bit NOT NULL,
        [Tin] nvarchar(20) NOT NULL,
        [AliasKey] nvarchar(7) NOT NULL,
        [ConsoMax2] nvarchar(7) NOT NULL,
        [ImportedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Customers] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE TABLE [Products] (
        [Id] int NOT NULL IDENTITY,
        [CProdNo] nvarchar(4) NOT NULL,
        [ProdNo] int NOT NULL,
        [ProdDesc] nvarchar(75) NOT NULL,
        [PackSize] nvarchar(10) NOT NULL,
        [Pieces] int NOT NULL,
        [QtyPerPc] int NOT NULL,
        [InnerQty] int NOT NULL,
        [Um] nvarchar(3) NOT NULL,
        [Supplier] int NOT NULL,
        [PriceList] bit NOT NULL,
        [TaxRate] decimal(6,4) NOT NULL,
        [ImportedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Products] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE TABLE [SalesOrders] (
        [SoId] int NOT NULL IDENTITY,
        [SoNo] int NULL,
        [DocNo] int NULL,
        [CustKey] nvarchar(7) NOT NULL,
        [CusName] nvarchar(50) NOT NULL,
        [CKey] nvarchar(5) NOT NULL,
        [OrderDate] date NOT NULL,
        [CCode] int NOT NULL,
        [WhseNo] int NOT NULL,
        [CustWhse] int NOT NULL,
        [ShipToLn1] nvarchar(75) NOT NULL,
        [ShipToLn2] nvarchar(75) NOT NULL,
        [DelArea] nvarchar(75) NOT NULL,
        [Term] int NOT NULL,
        [TermDays] int NOT NULL,
        [Salesman] int NOT NULL,
        [CsMan] nvarchar(4) NOT NULL,
        [PoNum] nvarchar(15) NOT NULL,
        [PoDate] date NULL,
        [InvRem] nvarchar(100) NOT NULL,
        [Remarks] nvarchar(60) NOT NULL,
        [Tpc] bit NOT NULL,
        [Offshore] bit NOT NULL,
        [ExBranch] bit NOT NULL,
        [VatId] nvarchar(1) NOT NULL,
        [ExpectDel] bit NOT NULL,
        [UserName] nvarchar(20) NOT NULL,
        [SysDate] date NULL,
        [OrNo] int NULL,
        [ChkDate] date NULL,
        [OrAmt] decimal(10,2) NULL,
        [SoTymStart] datetime2 NULL,
        [SoTymEnd] datetime2 NULL,
        [SoElapsed] nvarchar(75) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [CreatedBy] nvarchar(max) NOT NULL,
        [UpdatedAt] datetime2 NULL,
        [UpdatedBy] nvarchar(max) NULL,
        [InvNo] int NULL,
        [InvDate] date NULL,
        [InvAmt] decimal(12,2) NULL,
        [InvTax] decimal(12,2) NULL,
        [TransInv] int NULL,
        [RsrNo] int NULL,
        [RsrDate] date NULL,
        [OrigSo] int NULL,
        [RFlag] bit NULL,
        [DcsNo] int NULL,
        [MjReqNo] int NULL,
        [Promodel] bit NULL,
        [PrintFccor] bit NULL,
        [DrNo] int NULL,
        [PoNo] int NULL,
        [GrNo] int NULL,
        [BirNo] int NULL,
        [DpiNo] int NULL,
        [DpiDate] date NULL,
        [Depot] nvarchar(1) NULL,
        [TransTag] nvarchar(1) NULL,
        [RTotCs] int NULL,
        [RTotPc] int NULL,
        [Status] nvarchar(1) NULL,
        [CrAuthor] nvarchar(1) NULL,
        [StatDesc] nvarchar(15) NULL,
        [CauseFail] nvarchar(100) NULL,
        [Transmit] date NULL,
        [PickListed] date NULL,
        [PickNo] int NULL,
        [PickTDate] date NULL,
        [ServeDate] date NULL,
        [FccrDate] date NULL,
        [PassDate] date NULL,
        [Delivered] date NULL,
        [RrNo] int NULL,
        [RrDate] date NULL,
        [PlateNo] nvarchar(10) NULL,
        [Trucker] nvarchar(35) NULL,
        [Driver] nvarchar(35) NULL,
        [VsNo] int NULL,
        [VsDate] date NULL,
        [VsRemarks] nvarchar(50) NULL,
        [BirFrom] int NULL,
        [BirTo] int NULL,
        [Cewit] decimal(12,2) NULL,
        [OldCsMan] nvarchar(4) NULL,
        [OldWhseNo] int NULL,
        [OldSMan] int NULL,
        [TrType] int NULL,
        [ServeWh] int NULL,
        [DssNo] nvarchar(8) NULL,
        [DssAmt] decimal(12,2) NULL,
        [DssDate] date NULL,
        [Allocate] bit NULL,
        [FccosNo] int NULL,
        [FccosAmt] decimal(12,2) NULL,
        [Cl] decimal(12,2) NULL,
        [CurSlAmt] decimal(12,2) NULL,
        [CurrentSo] decimal(12,2) NULL,
        [CurrPay] decimal(12,2) NULL,
        [PendingSo] decimal(12,2) NULL,
        [OrNo1] int NULL,
        [OrDate1] date NULL,
        [OrAmt1] decimal(12,2) NULL,
        [CheckNo1] nvarchar(10) NULL,
        [CheckDate1] date NULL,
        [Invoice1] int NULL,
        [ChainCl] int NULL,
        [ChainCode] nvarchar(4) NULL,
        [Reason] nvarchar(75) NULL,
        [ReasonCode] int NULL,
        [WithVat] bit NULL,
        [SubdSMan] int NULL,
        [SubdName] nvarchar(30) NULL,
        [RefRgwNo] int NULL,
        [RefRgwDate] date NULL,
        [RefRgwAmt] decimal(12,2) NULL,
        [Rfc4Rgw] int NULL,
        [JobberWhse] int NULL,
        [JobberCKey] nvarchar(5) NULL,
        [Rem1] nvarchar(75) NULL,
        [Rem2] nvarchar(75) NULL,
        [Rem3] nvarchar(75) NULL,
        [VhType] nvarchar(3) NULL,
        [ChargeType] int NULL,
        [Rate] decimal(12,2) NULL,
        [Drops] int NULL,
        [DocClass] nvarchar(1) NULL,
        [RefSoReq] int NULL,
        [VisMin] bit NULL,
        [Vessel] nvarchar(15) NULL,
        [WaybillNo] nvarchar(15) NULL,
        [Voyage] nvarchar(15) NULL,
        [Van] nvarchar(15) NULL,
        [BlNo] nvarchar(15) NULL,
        [Edd] date NULL,
        [Eda2] date NULL,
        [DelWhse] int NULL,
        [Moe] bit NULL,
        [TimeStart] datetime2 NULL,
        [TimeEnd] datetime2 NULL,
        [Elapsed] nvarchar(75) NULL,
        [IsPsuedoSo] bit NULL,
        [ExtWhse] bit NULL,
        [DrpCust] nvarchar(7) NULL,
        CONSTRAINT [PK_SalesOrders] PRIMARY KEY ([SoId])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE TABLE [PoLogs] (
        [Id] int NOT NULL IDENTITY,
        [PoNum] nvarchar(15) NOT NULL,
        [PoDate] date NULL,
        [SoNo] int NULL,
        [SoId] int NULL,
        [OrderDate] date NULL,
        [CustKey] nvarchar(7) NOT NULL,
        [CusName] nvarchar(50) NOT NULL,
        [IsSeeded] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_PoLogs] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_PoLogs_SalesOrders_SoId] FOREIGN KEY ([SoId]) REFERENCES [SalesOrders] ([SoId]) ON DELETE SET NULL
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE TABLE [SalesOrderLines] (
        [Id] int NOT NULL IDENTITY,
        [SoId] int NOT NULL,
        [DocNo] int NULL,
        [LineNo] int NOT NULL,
        [CProdNo] nvarchar(4) NOT NULL,
        [ProdNo] int NOT NULL,
        [ProdDesc] nvarchar(50) NOT NULL,
        [PackSize] nvarchar(10) NOT NULL,
        [QtyCs] int NOT NULL,
        [QtyPc] int NOT NULL,
        [Pieces] int NOT NULL,
        [QtyPerPc] int NOT NULL,
        [Um] nvarchar(3) NOT NULL,
        [Supplier] int NOT NULL,
        [CSupplier] nvarchar(2) NOT NULL,
        [PriceList] bit NOT NULL,
        [TaxRate] decimal(6,4) NOT NULL,
        [Class] int NOT NULL,
        [FreeGoods] bit NOT NULL,
        [InvNo] int NULL,
        [Price] decimal(12,2) NULL,
        [ZPrice] decimal(12,2) NULL,
        [Amt] decimal(12,2) NULL,
        [NetAmt] decimal(12,2) NULL,
        [Taxable] decimal(12,2) NULL,
        [Tax] decimal(12,2) NULL,
        [Cost] decimal(12,2) NULL,
        [Uc] decimal(12,2) NULL,
        [OldAmt] decimal(12,2) NULL,
        [OldCost] decimal(12,2) NULL,
        [F10430] decimal(12,2) NULL,
        [Discount1] decimal(12,2) NULL,
        [Discount2] decimal(12,2) NULL,
        [Discount3] decimal(12,2) NULL,
        [Discount4] decimal(12,2) NULL,
        [Discount1S] decimal(12,2) NULL,
        [Discount1C] decimal(12,2) NULL,
        [Discount2S] decimal(12,2) NULL,
        [Discount2C] decimal(12,2) NULL,
        [Discount3S] decimal(12,2) NULL,
        [Discount3C] decimal(12,2) NULL,
        [Cash2S] decimal(12,2) NULL,
        [Cash2C] decimal(12,2) NULL,
        [Free1S] decimal(12,2) NULL,
        [Free1C] decimal(12,2) NULL,
        [FreeQCs1] decimal(9,3) NULL,
        [FreeQPc1] int NULL,
        [FreeQCs2] decimal(9,3) NULL,
        [FreeQPc2] int NULL,
        [FreeAdd] bit NULL,
        [FreeProd] bit NULL,
        [AutoFree] bit NULL,
        [FgDiscType] date NULL,
        [FgQtyCs] int NULL,
        [FgQtyPc] int NULL,
        [EpCs] int NULL,
        [StkFlag] int NULL,
        [OrigQtyCs] int NULL,
        [OrigQtyPc] int NULL,
        [Weight] int NULL,
        [JobArea] decimal(12,2) NULL,
        [DpAgeNo] int NULL,
        [Batch] nvarchar(10) NULL,
        [RefSoReq] int NULL,
        [RrNo] int NULL,
        [RrDate] date NULL,
        [DrpCust] nvarchar(7) NULL,
        CONSTRAINT [PK_SalesOrderLines] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_SalesOrderLines_SalesOrders_SoId] FOREIGN KEY ([SoId]) REFERENCES [SalesOrders] ([SoId]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (8, N''Encode and view sales orders'', N''sales-orders'', N''Sales Order Encoding'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (8, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Customers_CustKey] ON [Customers] ([CustKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE INDEX [IX_PoLogs_PoNum] ON [PoLogs] ([PoNum]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE INDEX [IX_PoLogs_SoId] ON [PoLogs] ([SoId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Products_CProdNo] ON [Products] ([CProdNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE INDEX [IX_SalesOrderLines_SoId_LineNo] ON [SalesOrderLines] ([SoId], [LineNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE INDEX [IX_SalesOrders_CustKey] ON [SalesOrders] ([CustKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE INDEX [IX_SalesOrders_OrderDate] ON [SalesOrders] ([OrderDate]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE INDEX [IX_SalesOrders_PoNum] ON [SalesOrders] ([PoNum]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    CREATE INDEX [IX_SalesOrders_SoNo] ON [SalesOrders] ([SoNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260818121908_AddSalesOrderModule'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260818121908_AddSalesOrderModule', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    ALTER TABLE [Products] ADD [NewPrice] decimal(8,2) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    ALTER TABLE [Products] ADD [OldPrice1] decimal(8,2) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    ALTER TABLE [Products] ADD [PriceFrom] date NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    ALTER TABLE [Products] ADD [Srp] decimal(7,2) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    CREATE TABLE [PriceHistories] (
        [Id] int NOT NULL IDENTITY,
        [ProdNo] int NOT NULL,
        [Effective] date NULL,
        [NpAfVat] decimal(8,2) NOT NULL,
        [ImportedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_PriceHistories] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    CREATE TABLE [Zone2AddOns] (
        [Id] int NOT NULL IDENTITY,
        [Branch] nvarchar(10) NOT NULL,
        [CustKey] nvarchar(7) NOT NULL,
        [CProdNo] nvarchar(4) NOT NULL,
        [EffDate] date NULL,
        [AddOn] decimal(7,2) NOT NULL,
        [Rate] decimal(9,4) NOT NULL,
        [FixAmt] decimal(9,4) NOT NULL,
        [ImportedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Zone2AddOns] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    CREATE TABLE [ZoneAddOns] (
        [Id] int NOT NULL IDENTITY,
        [Branch] nvarchar(10) NOT NULL,
        [CProdNo] nvarchar(4) NOT NULL,
        [CZone] nvarchar(4) NOT NULL,
        [EffDate] date NULL,
        [AddOn] decimal(12,4) NOT NULL,
        [Rate] decimal(9,6) NOT NULL,
        [FixAmt] decimal(9,4) NOT NULL,
        [ImportedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_ZoneAddOns] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    CREATE INDEX [IX_PriceHistories_ProdNo] ON [PriceHistories] ([ProdNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    CREATE INDEX [IX_Zone2AddOns_Branch_CProdNo_CustKey] ON [Zone2AddOns] ([Branch], [CProdNo], [CustKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    CREATE INDEX [IX_ZoneAddOns_Branch_CProdNo_CZone] ON [ZoneAddOns] ([Branch], [CProdNo], [CZone]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819054201_AddPricingMasters'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260819054201_AddPricingMasters', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819085035_AddCustomerZone'
)
BEGIN
    CREATE TABLE [CustomerZones] (
        [Id] int NOT NULL IDENTITY,
        [Branch] nvarchar(10) NOT NULL,
        [CustKey] nvarchar(7) NOT NULL,
        [CZone] nvarchar(4) NOT NULL,
        [ImportedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_CustomerZones] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819085035_AddCustomerZone'
)
BEGIN
    CREATE INDEX [IX_CustomerZones_Branch] ON [CustomerZones] ([Branch]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819085035_AddCustomerZone'
)
BEGIN
    CREATE INDEX [IX_CustomerZones_CustKey] ON [CustomerZones] ([CustKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819085035_AddCustomerZone'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260819085035_AddCustomerZone', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819112350_AddDocClasses'
)
BEGIN
    CREATE TABLE [DocClasses] (
        [Code] nvarchar(1) NOT NULL,
        [Description] nvarchar(20) NOT NULL,
        CONSTRAINT [PK_DocClasses] PRIMARY KEY ([Code])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260819112350_AddDocClasses'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260819112350_AddDocClasses', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260820135222_AddCustomerServeWhDelWhse'
)
BEGIN
    ALTER TABLE [Customers] ADD [DelWhse] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260820135222_AddCustomerServeWhDelWhse'
)
BEGIN
    ALTER TABLE [Customers] ADD [ServeWh] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260820135222_AddCustomerServeWhDelWhse'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260820135222_AddCustomerServeWhDelWhse', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260822071117_AddBranchScoping'
)
BEGIN
    ALTER TABLE [Users] ADD [BranchCode] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260822071117_AddBranchScoping'
)
BEGIN
    ALTER TABLE [SalesOrders] ADD [Branch] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260822071117_AddBranchScoping'
)
BEGIN
    EXEC(N'UPDATE [Users] SET [BranchCode] = NULL
    WHERE [Id] = 1;
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260822071117_AddBranchScoping'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260822071117_AddBranchScoping', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260824092903_AddCustomerCusNameIndex'
)
BEGIN
    CREATE INDEX [IX_Customers_CusName] ON [Customers] ([CusName]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260824092903_AddCustomerCusNameIndex'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260824092903_AddCustomerCusNameIndex', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260828050540_AddSalesOrderCancelDate'
)
BEGIN
    ALTER TABLE [SalesOrders] ADD [CancelDate] date NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260828050540_AddSalesOrderCancelDate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260828050540_AddSalesOrderCancelDate', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260828122012_AddCustomerIdentifierMap'
)
BEGIN
    CREATE TABLE [CustomerIdentifierMaps] (
        [Id] int NOT NULL IDENTITY,
        [Identifier] nvarchar(100) NOT NULL,
        [CustKey] nvarchar(7) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [CreatedBy] nvarchar(100) NOT NULL,
        [UpdatedAt] datetime2 NULL,
        [UpdatedBy] nvarchar(100) NULL,
        CONSTRAINT [PK_CustomerIdentifierMaps] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260828122012_AddCustomerIdentifierMap'
)
BEGIN
    CREATE UNIQUE INDEX [IX_CustomerIdentifierMaps_Identifier] ON [CustomerIdentifierMaps] ([Identifier]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260828122012_AddCustomerIdentifierMap'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260828122012_AddCustomerIdentifierMap', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260828134642_AddSalesOrderSourceFileHash'
)
BEGIN
    ALTER TABLE [SalesOrders] ADD [SourceFileHash] nvarchar(64) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260828134642_AddSalesOrderSourceFileHash'
)
BEGIN
    ALTER TABLE [SalesOrders] ADD [SourceFileName] nvarchar(255) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260828134642_AddSalesOrderSourceFileHash'
)
BEGIN
    CREATE INDEX [IX_SalesOrders_SourceFileHash] ON [SalesOrders] ([SourceFileHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260828134642_AddSalesOrderSourceFileHash'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260828134642_AddSalesOrderSourceFileHash', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829062142_AddSalesOrderLineOosSync'
)
BEGIN
    ALTER TABLE [SalesOrderLines] ADD [AllocatedQtyCs] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829062142_AddSalesOrderLineOosSync'
)
BEGIN
    ALTER TABLE [SalesOrderLines] ADD [AllocatedQtyPc] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829062142_AddSalesOrderLineOosSync'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260829062142_AddSalesOrderLineOosSync', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829063431_AddOosReportPermission'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (9, N''View out-of-stock report for sales orders'', N''oos-report'', N''OOS Report'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829063431_AddOosReportPermission'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (9, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829063431_AddOosReportPermission'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260829063431_AddOosReportPermission', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829065432_AddOosSyncLineTable'
)
BEGIN
    DECLARE @var nvarchar(max);
    SELECT @var = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[SalesOrderLines]') AND [c].[name] = N'AllocatedQtyCs');
    IF @var IS NOT NULL EXEC(N'ALTER TABLE [SalesOrderLines] DROP CONSTRAINT ' + @var + ';');
    ALTER TABLE [SalesOrderLines] DROP COLUMN [AllocatedQtyCs];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829065432_AddOosSyncLineTable'
)
BEGIN
    DECLARE @var1 nvarchar(max);
    SELECT @var1 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[SalesOrderLines]') AND [c].[name] = N'AllocatedQtyPc');
    IF @var1 IS NOT NULL EXEC(N'ALTER TABLE [SalesOrderLines] DROP CONSTRAINT ' + @var1 + ';');
    ALTER TABLE [SalesOrderLines] DROP COLUMN [AllocatedQtyPc];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829065432_AddOosSyncLineTable'
)
BEGIN
    CREATE TABLE [OosSyncLines] (
        [Id] int NOT NULL IDENTITY,
        [SoId] int NOT NULL,
        [CProdNo] nvarchar(4) NOT NULL,
        [AllocatedQtyCs] int NOT NULL,
        [AllocatedQtyPc] int NOT NULL,
        [StkFlag] int NULL,
        [SyncedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_OosSyncLines] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_OosSyncLines_SalesOrders_SoId] FOREIGN KEY ([SoId]) REFERENCES [SalesOrders] ([SoId]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829065432_AddOosSyncLineTable'
)
BEGIN
    CREATE UNIQUE INDEX [IX_OosSyncLines_SoId_CProdNo] ON [OosSyncLines] ([SoId], [CProdNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829065432_AddOosSyncLineTable'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260829065432_AddOosSyncLineTable', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829085909_AddSalesOrderLockFlag'
)
BEGIN
    ALTER TABLE [SalesOrders] ADD [IsLocked] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829085909_AddSalesOrderLockFlag'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260829085909_AddSalesOrderLockFlag', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829091835_AddSalesOrderResyncFlags'
)
BEGIN
    ALTER TABLE [SalesOrders] ADD [NeedsResync] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829091835_AddSalesOrderResyncFlags'
)
BEGIN
    ALTER TABLE [SalesOrders] ADD [ResyncFailed] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260829091835_AddSalesOrderResyncFlags'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260829091835_AddSalesOrderResyncFlags', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260901015152_AddSalesOrderWorkflowStatus'
)
BEGIN
    ALTER TABLE [SalesOrders] ADD [WorkflowStatus] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260901015152_AddSalesOrderWorkflowStatus'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260901015152_AddSalesOrderWorkflowStatus', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260901093801_AddOosSyncLineNetAmt'
)
BEGIN
    ALTER TABLE [OosSyncLines] ADD [NetAmt] decimal(12,2) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260901093801_AddOosSyncLineNetAmt'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260901093801_AddOosSyncLineNetAmt', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260902010344_AddPricelistCategoryAndBarcodes'
)
BEGIN
    ALTER TABLE [Products] ADD [Barcode] nvarchar(16) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260902010344_AddPricelistCategoryAndBarcodes'
)
BEGIN
    ALTER TABLE [Products] ADD [CaseBarcode] nvarchar(18) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260902010344_AddPricelistCategoryAndBarcodes'
)
BEGIN
    ALTER TABLE [Products] ADD [Category] nvarchar(4) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260902010344_AddPricelistCategoryAndBarcodes'
)
BEGIN
    CREATE TABLE [ProductCategories] (
        [CategoryCode] nvarchar(4) NOT NULL,
        [GroupNo] int NOT NULL,
        [GroupDesc] nvarchar(30) NOT NULL,
        [SubCat] nvarchar(50) NOT NULL,
        [SeqNo] int NOT NULL,
        CONSTRAINT [PK_ProductCategories] PRIMARY KEY ([CategoryCode])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260902010344_AddPricelistCategoryAndBarcodes'
)
BEGIN
    CREATE INDEX [IX_Products_Category] ON [Products] ([Category]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260902010344_AddPricelistCategoryAndBarcodes'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260902010344_AddPricelistCategoryAndBarcodes', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260902022024_AddPricelistExportPermission'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (10, N''Generate branch pricelist Excel exports'', N''pricelist-export'', N''Pricelist Export'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260902022024_AddPricelistExportPermission'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (10, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260902022024_AddPricelistExportPermission'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260902022024_AddPricelistExportPermission', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903110320_RenameCustomerZoneToCustomerBranchZone'
)
BEGIN
    EXEC sp_rename N'[CustomerZones]', N'CustomerBranchZones', 'OBJECT';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903110320_RenameCustomerZoneToCustomerBranchZone'
)
BEGIN
    EXEC sp_rename N'[CustomerBranchZones].[IX_CustomerZones_Branch]', N'IX_CustomerBranchZones_Branch', 'INDEX';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903110320_RenameCustomerZoneToCustomerBranchZone'
)
BEGIN
    EXEC sp_rename N'[CustomerBranchZones].[IX_CustomerZones_CustKey]', N'IX_CustomerBranchZones_CustKey', 'INDEX';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903110320_RenameCustomerZoneToCustomerBranchZone'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260903110320_RenameCustomerZoneToCustomerBranchZone', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903125642_AddRecNoToPerBranchTables'
)
BEGIN
    ALTER TABLE [ZoneAddOns] ADD [RecNo] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903125642_AddRecNoToPerBranchTables'
)
BEGIN
    ALTER TABLE [Zone2AddOns] ADD [RecNo] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903125642_AddRecNoToPerBranchTables'
)
BEGIN
    ALTER TABLE [CustomerBranchZones] ADD [RecNo] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903125642_AddRecNoToPerBranchTables'
)
BEGIN
    CREATE INDEX [IX_ZoneAddOns_Branch_RecNo] ON [ZoneAddOns] ([Branch], [RecNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903125642_AddRecNoToPerBranchTables'
)
BEGIN
    CREATE INDEX [IX_Zone2AddOns_Branch_RecNo] ON [Zone2AddOns] ([Branch], [RecNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903125642_AddRecNoToPerBranchTables'
)
BEGIN
    CREATE INDEX [IX_CustomerBranchZones_Branch_RecNo] ON [CustomerBranchZones] ([Branch], [RecNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903125642_AddRecNoToPerBranchTables'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260903125642_AddRecNoToPerBranchTables', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903134201_AddRecNoToPriceHistory'
)
BEGIN
    ALTER TABLE [PriceHistories] ADD [RecNo] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903134201_AddRecNoToPriceHistory'
)
BEGIN
    CREATE INDEX [IX_PriceHistories_RecNo] ON [PriceHistories] ([RecNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260903134201_AddRecNoToPriceHistory'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260903134201_AddRecNoToPriceHistory', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904063910_AddPrlistX2Restrictions'
)
BEGIN
    CREATE TABLE [PrlistX2Restrictions] (
        [Id] int NOT NULL IDENTITY,
        [CProdNo] nvarchar(4) NOT NULL,
        [Zone] nvarchar(4) NOT NULL,
        [ImportedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_PrlistX2Restrictions] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904063910_AddPrlistX2Restrictions'
)
BEGIN
    CREATE UNIQUE INDEX [IX_PrlistX2Restrictions_CProdNo_Zone] ON [PrlistX2Restrictions] ([CProdNo], [Zone]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904063910_AddPrlistX2Restrictions'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260904063910_AddPrlistX2Restrictions', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904065111_AddProductBrandFields'
)
BEGIN
    ALTER TABLE [Products] ADD [Brand] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904065111_AddProductBrandFields'
)
BEGIN
    ALTER TABLE [Products] ADD [PhOut] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904065111_AddProductBrandFields'
)
BEGIN
    ALTER TABLE [Products] ADD [SBrand] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904065111_AddProductBrandFields'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260904065111_AddProductBrandFields', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904072602_AddLegacyMonitoringPermission'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (11, N''View legacy DBF sync status and trigger manual syncs'', N''legacy-monitoring'', N''Legacy Monitoring'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904072602_AddLegacyMonitoringPermission'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (11, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904072602_AddLegacyMonitoringPermission'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260904072602_AddLegacyMonitoringPermission', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904082944_AddPrlistXRestrictions'
)
BEGIN
    CREATE TABLE [PrlistXRestrictions] (
        [Id] int NOT NULL IDENTITY,
        [CProdNo] nvarchar(4) NOT NULL,
        [ImportedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_PrlistXRestrictions] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904082944_AddPrlistXRestrictions'
)
BEGIN
    CREATE UNIQUE INDEX [IX_PrlistXRestrictions_CProdNo] ON [PrlistXRestrictions] ([CProdNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904082944_AddPrlistXRestrictions'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260904082944_AddPrlistXRestrictions', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260904083027_PendingModelCheck'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260904083027_PendingModelCheck', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260905080058_AddSyncLog'
)
BEGIN
    CREATE TABLE [SyncLogs] (
        [Id] int NOT NULL IDENTITY,
        [Section] nvarchar(50) NOT NULL,
        [LastSyncedUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_SyncLogs] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260905080058_AddSyncLog'
)
BEGIN
    CREATE UNIQUE INDEX [IX_SyncLogs_Section] ON [SyncLogs] ([Section]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260905080058_AddSyncLog'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260905080058_AddSyncLog', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260905124138_AddLastLoginAtToUser'
)
BEGIN
    ALTER TABLE [Users] ADD [LastLoginAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260905124138_AddLastLoginAtToUser'
)
BEGIN
    EXEC(N'UPDATE [Users] SET [LastLoginAt] = NULL
    WHERE [Id] = 1;
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260905124138_AddLastLoginAtToUser'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260905124138_AddLastLoginAtToUser', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907025603_AddPricelistZoneExportPermission'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] ON;
    EXEC(N'INSERT INTO [Permissions] ([Id], [Description], [Key], [Name])
    VALUES (12, N''Generate branch pricelist Excel exports by zone'', N''pricelist-zone-export'', N''Pricelist by Zone'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Description', N'Key', N'Name') AND [object_id] = OBJECT_ID(N'[Permissions]'))
        SET IDENTITY_INSERT [Permissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907025603_AddPricelistZoneExportPermission'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] ON;
    EXEC(N'INSERT INTO [RolePermissions] ([PermissionId], [RoleId])
    VALUES (12, 1)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'PermissionId', N'RoleId') AND [object_id] = OBJECT_ID(N'[RolePermissions]'))
        SET IDENTITY_INSERT [RolePermissions] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907025603_AddPricelistZoneExportPermission'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260907025603_AddPricelistZoneExportPermission', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907030410_PendingModelCheck2'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260907030410_PendingModelCheck2', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907042118_AddWhseNoToCustomerBranchZone'
)
BEGIN
    ALTER TABLE [CustomerBranchZones] ADD [WhseNo] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907042118_AddWhseNoToCustomerBranchZone'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260907042118_AddWhseNoToCustomerBranchZone', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907050103_AddCuwhsenosToSite'
)
BEGIN
    ALTER TABLE [Sites] ADD [Cuwhsenos] nvarchar(max) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907050103_AddCuwhsenosToSite'
)
BEGIN
    UPDATE Sites SET Cuwhsenos = '12,28,24,21,26,25,45,23,87' WHERE Code = 'CDC-B';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907050103_AddCuwhsenosToSite'
)
BEGIN
    UPDATE Sites SET Cuwhsenos = '19,79' WHERE Code = 'LUC-B';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907050103_AddCuwhsenosToSite'
)
BEGIN

                    INSERT INTO Sites (Name, Code, Address, Phone, ContactPerson, Description, Cuwhsenos, IsActive, CreatedAt, CreatedBy, CompanyId, SiteTypeId)
                    VALUES
                    ('MEXICO',  'MEX-B', '', '', '', '', '10',        1, GETUTCDATE(), 'system', 1, 1),
                    ('DAGUPAN', 'DAG-B', '', '', '', '', '21,26,45,86', 1, GETUTCDATE(), 'system', 1, 1),
                    ('NAGA',    'NAG-B', '', '', '', '', '23,45,94',  1, GETUTCDATE(), 'system', 1, 1),
                    ('ISABELA', 'ISA-B', '', '', '', '', '26,96',     1, GETUTCDATE(), 'system', 1, 1),
                    ('LEGAZPI', 'LEG-B', '', '', '', '', '16,45,36',  1, GETUTCDATE(), 'system', 1, 1);
                
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907050103_AddCuwhsenosToSite'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260907050103_AddCuwhsenosToSite', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907051455_AddHondurasSite'
)
BEGIN

                    IF NOT EXISTS (SELECT 1 FROM Sites WHERE Code = 'HON-B')
                    INSERT INTO Sites (Name, Code, Address, Phone, ContactPerson, Description, Cuwhsenos, IsActive, CreatedAt, CreatedBy, CompanyId, SiteTypeId)
                    VALUES ('HONDURAS', 'HON-B', '', '', '', '', '', 1, GETUTCDATE(), 'system', 1, 1);
                
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907051455_AddHondurasSite'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260907051455_AddHondurasSite', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907052458_AddPricesOffHonAndVisminSites'
)
BEGIN
    ALTER TABLE [Sites] ADD [PricesOffHon] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907052458_AddPricesOffHonAndVisminSites'
)
BEGIN

                    UPDATE Sites SET PricesOffHon = 1
                    WHERE Code IN ('CDC-B','MEX-B','DAG-B','NAG-B','ISA-B','LUC-B','LEG-B','HON-B');
                
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907052458_AddPricesOffHonAndVisminSites'
)
BEGIN

                    INSERT INTO Sites (Name, Code, Address, Phone, ContactPerson, Description, Cuwhsenos, PricesOffHon, IsActive, CreatedAt, CreatedBy, CompanyId, SiteTypeId)
                    SELECT v.Name, v.Code, '', '', '', '', v.Cuwhsenos, 0, 1, GETUTCDATE(), 'system', 1, 1
                    FROM (VALUES
                        ('CEBU',               'CEB-B', '41,81'),
                        ('ILOILO',             'ILO-B', '42,82'),
                        ('BACOLOD',            'BAC-B', '43,83'),
                        ('TACLOBAN',           'TAC-B', '44,84'),
                        ('CAGAYAN DE ORO',     'CDO-B', '61,65,91'),
                        ('DAVAO',              'DAV-B', '62,92'),
                        ('ZAMBOANGA',          'ZAM-B', '63,93'),
                        ('DUMAGUETE',          'DUM-B', '67,99'),
                        ('GEN. SANTOS',        'GEN-B', '64,97'),
                        ('BUTUAN',             'BUT-B', '69,73'),
                        ('KIDAPAWAN',          'KID-B', '54,89'),
                        ('ROXAS',              'ROX-B', '57,37'),
                        ('TAGUM',              'TGM-B', '48,33'),
                        ('OZAMIZ',             'OZA-B', '65,38'),
                        ('PANABO',             'PAN-B', '55,32'),
                        ('VALENCIA',           'VAL-B', '58,18'),
                        ('SAN VICENTE SALES',  'SVS-B', '46')
                    ) AS v(Name, Code, Cuwhsenos)
                    WHERE NOT EXISTS (SELECT 1 FROM Sites s WHERE s.Code = v.Code);
                
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907052458_AddPricesOffHonAndVisminSites'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260907052458_AddPricesOffHonAndVisminSites', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907111257_AddInactiveToCustomerBranchZone'
)
BEGIN
    ALTER TABLE [CustomerBranchZones] ADD [Inactive] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907111257_AddInactiveToCustomerBranchZone'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260907111257_AddInactiveToCustomerBranchZone', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    DROP TABLE [CustomerBranchZones];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    DROP INDEX [IX_Customers_CustKey] ON [Customers];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    ALTER TABLE [Customers] ADD [Branch] nvarchar(10) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    ALTER TABLE [Customers] ADD [Inactive] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    ALTER TABLE [Customers] ADD [RecNo] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    CREATE INDEX [IX_Customers_Branch] ON [Customers] ([Branch]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    CREATE INDEX [IX_Customers_Branch_RecNo] ON [Customers] ([Branch], [RecNo]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    CREATE INDEX [IX_Customers_CustKey] ON [Customers] ([CustKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    DELETE FROM Customers WHERE Branch = '';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907115859_MergeCustomerAndCustomerBranchZone'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260907115859_MergeCustomerAndCustomerBranchZone', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907122729_AddFirstOrderToCustomer'
)
BEGIN
    ALTER TABLE [Customers] ADD [FirstOrder] date NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260907122729_AddFirstOrderToCustomer'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260907122729_AddFirstOrderToCustomer', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260908091942_AddZoneMast'
)
BEGIN
    CREATE TABLE [ZoneMasts] (
        [Id] int NOT NULL IDENTITY,
        [Branch] nvarchar(10) NOT NULL,
        [CZone] nvarchar(4) NOT NULL,
        [CDesc] nvarchar(20) NOT NULL,
        [ImportedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_ZoneMasts] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260908091942_AddZoneMast'
)
BEGIN
    CREATE INDEX [IX_ZoneMasts_Branch_CZone] ON [ZoneMasts] ([Branch], [CZone]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20260908091942_AddZoneMast'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20260908091942_AddZoneMast', N'10.0.9');
END;

COMMIT;
GO

