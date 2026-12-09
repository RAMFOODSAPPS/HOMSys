using HOMSys.Application.Interfaces;
using HOMSys.Application.Services;
using HOMSys.Infrastructure.Data;
using HOMSys.Infrastructure.Collections;
using HOMSys.Infrastructure.Repositories;
using HOMSys.Infrastructure.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace HOMSys.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        services.AddDbContext<AppDbContext>(options =>
            options.UseSqlServer(config.GetConnectionString("DefaultConnection"),
                sql => sql.CommandTimeout(120)));

        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IRoleRepository, RoleRepository>();
        services.AddScoped<IPermissionRepository, PermissionRepository>();
        services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
        services.AddScoped<ICompanyRepository, CompanyRepository>();
        services.AddSingleton<IFileStorage, HOMSys.Infrastructure.Storage.BlobFileStorage>();
        services.AddScoped<IDepartmentRepository, DepartmentRepository>();
        services.AddHttpContextAccessor();
        services.AddScoped<ISiteRepository, SiteRepository>();
        services.AddScoped<ISiteTypeRepository, SiteTypeRepository>();

        // Sales order encoding
        services.AddScoped<ICustomerRepository, CustomerRepository>();
        services.AddScoped<IProductRepository, ProductRepository>();
        services.AddScoped<IPoLogRepository, PoLogRepository>();
        services.AddScoped<IDocClassRepository, DocClassRepository>();
        services.AddScoped<ISalesOrderRepository, SalesOrderRepository>();
        services.AddScoped<IOosSyncRepository, OosSyncRepository>();
        services.AddScoped<ISyncLogRepository, SyncLogRepository>();
        services.AddScoped<IPricingRepository, PricingRepository>();
        services.AddScoped<ICustomerIdentifierMapRepository, CustomerIdentifierMapRepository>();
        services.AddScoped<IAnalyticsRepository, AnalyticsRepository>();
        services.AddScoped<ITasafLookupRepository, TasafLookupRepository>();
        services.AddScoped<ITasafRepository, TasafRepository>();
        services.AddScoped<ITparRepository, TparRepository>();
        services.AddScoped<ITasafWorksheetRepository, TasafWorksheetRepository>();
        services.AddScoped<INotificationRepository, NotificationRepository>();
        services.AddScoped<IFormLayoutRepository, FormLayoutRepository>();
        services.AddScoped<ICustomerMasterRepository, CustomerMasterRepository>();

        services.AddScoped<AuthService>();
        services.AddScoped<UserService>();
        services.AddScoped<CompanyService>();
        services.AddScoped<DepartmentService>();
        services.AddScoped<SiteService>();
        services.AddScoped<SiteTypeService>();
        services.AddScoped<SalesOrderService>();
        services.AddScoped<SalesOrderBridgeService>();
        services.AddScoped<CustomerWithholdingService>();
        services.AddScoped<CustomerBranchResolver>();
        services.AddScoped<PriceCalculationService>();
        services.AddScoped<PricelistExportService>();
        services.AddScoped<PricelistExcelBuilder>();
        services.AddScoped<ZonePricelistExportService>();
        services.AddScoped<ZonePricelistExcelBuilder>();
        services.AddScoped<GroupedPricelistService>();
        services.AddScoped<GroupedPricelistExcelBuilder>();
        services.AddScoped<PricingDataImporter>();
        services.AddScoped<PricingDeltaImporter>();
        services.AddScoped<PostedInvoiceSyncImporter>();
        services.AddScoped<ArofInvoiceSyncImporter>();
        services.AddScoped<ArofMirrorImporter>();
        services.AddScoped<InvoiceSyncRequestService>();
        services.AddScoped<HomsPostingService>();
        services.AddScoped<RfcFollowUpService>();
        services.AddScoped<BankMatchService>();
        services.AddScoped<CollectionService>();
        services.AddScoped<CollectionDocumentKindService>();
        services.AddScoped<BankStatementService>();
        services.AddScoped<BmsCollectionImporter>();
        services.AddScoped<BirSeriesImporter>();
        services.AddScoped<UserBranchService>();
        services.AddScoped<HOMSys.Infrastructure.Data.UserServicingBranchService>();
        services.AddScoped<HOMSys.Infrastructure.Data.UserGuideService>();
        services.AddScoped<HOMSys.Infrastructure.Data.TasafDashboardService>();
        services.AddScoped<HOMSys.Infrastructure.Data.TasafPostEvalService>();
        services.AddScoped<HOMSys.Application.Interfaces.ITasafPostEvalStarter>(sp => sp.GetRequiredService<HOMSys.Infrastructure.Data.TasafPostEvalService>());
        services.AddScoped<HOMSys.Infrastructure.Data.TasafDealService>();
        services.AddScoped<HOMSys.Application.Interfaces.ITasafDealSync>(sp => sp.GetRequiredService<HOMSys.Infrastructure.Data.TasafDealService>());

        // Collection receipt soft copies: Azure Blob when configured (production), else a local
        // folder for dev/test. Production MUST set Attachments:BlobConnectionString — App Service
        // local disk is not durable.
        var blob = config["Attachments:BlobConnectionString"];
        services.AddSingleton<IAttachmentStore>(string.IsNullOrWhiteSpace(blob)
            ? new LocalAttachmentStore(config["Attachments:LocalPath"] is { Length: > 0 } p ? p
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "HOMSys", "attachments"))
            : new BlobAttachmentStore(blob, config["Attachments:Container"] ?? "collection-attachments"));
        services.AddScoped<SyncStatusService>();
        services.AddScoped<AnalyticsService>();
        services.AddScoped<AnalyticsExcelBuilder>();
        services.AddScoped<TasafMasterService>();
        services.AddScoped<TasafPriceService>();
        services.AddScoped<TasafService>();
        services.AddScoped<TasafWorksheetService>();
        services.AddScoped<TparService>();
        services.AddScoped<HOMSys.Infrastructure.Rdp.RdpSalesService>();
        services.AddScoped<HOMSys.Infrastructure.Rdp.RdpUbaService>();
        services.AddScoped<NotificationService>();
        services.AddScoped<FormLayoutService>();
        services.AddScoped<ProductCatalogService>();
        services.AddScoped<CustomerMasterService>();

        return services;
    }
}
