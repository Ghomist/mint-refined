export namespace app {
	
	export class AddError {
	    input: string;
	    message: string;
	    authError: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AddError(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.input = source["input"];
	        this.message = source["message"];
	        this.authError = source["authError"];
	    }
	}
	export class AddResult {
	    data: profiles.Data;
	    added: string[];
	    depsAdded: string[];
	    skipped: string[];
	    errors: AddError[];
	
	    static createFrom(source: any = {}) {
	        return new AddResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.data = this.convertValues(source["data"], profiles.Data);
	        this.added = source["added"];
	        this.depsAdded = source["depsAdded"];
	        this.skipped = source["skipped"];
	        this.errors = this.convertValues(source["errors"], AddError);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SettingsView {
	    gamePak: string;
	    hasToken: boolean;
	    modioUser: string;
	    language: string;
	    checkAppUpdates: boolean;
	    autoUpdateMods: boolean;
	    moddedTag: boolean;
	    disabledLints: string[];
	    importedLegacy: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SettingsView(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.gamePak = source["gamePak"];
	        this.hasToken = source["hasToken"];
	        this.modioUser = source["modioUser"];
	        this.language = source["language"];
	        this.checkAppUpdates = source["checkAppUpdates"];
	        this.autoUpdateMods = source["autoUpdateMods"];
	        this.moddedTag = source["moddedTag"];
	        this.disabledLints = source["disabledLints"];
	        this.importedLegacy = source["importedLegacy"];
	    }
	}
	export class Bootstrap {
	    version: string;
	    settings: SettingsView;
	    installation?: drg.Installation;
	    profiles: profiles.Data;
	    legacyAvailable: boolean;
	    lints: string[];
	    dirs: paths.Dirs;
	    startupErrors: string[];
	    platform: string;
	
	    static createFrom(source: any = {}) {
	        return new Bootstrap(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.version = source["version"];
	        this.settings = this.convertValues(source["settings"], SettingsView);
	        this.installation = this.convertValues(source["installation"], drg.Installation);
	        this.profiles = this.convertValues(source["profiles"], profiles.Data);
	        this.legacyAvailable = source["legacyAvailable"];
	        this.lints = source["lints"];
	        this.dirs = this.convertValues(source["dirs"], paths.Dirs);
	        this.startupErrors = source["startupErrors"];
	        this.platform = source["platform"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class CacheInfo {
	    bytes: number;
	    dir: string;
	
	    static createFrom(source: any = {}) {
	        return new CacheInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.bytes = source["bytes"];
	        this.dir = source["dir"];
	    }
	}
	export class DepRef {
	    name: string;
	    url: string;
	
	    static createFrom(source: any = {}) {
	        return new DepRef(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.url = source["url"];
	    }
	}
	export class DialogFilter {
	    name: string;
	    extensions: string[];
	
	    static createFrom(source: any = {}) {
	        return new DialogFilter(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.extensions = source["extensions"];
	    }
	}
	export class GameState {
	    installation?: drg.Installation;
	    status: installer.GameStatus;
	    last?: installer.State;
	    dirty: boolean;
	    busy: string;
	
	    static createFrom(source: any = {}) {
	        return new GameState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.installation = this.convertValues(source["installation"], drg.Installation);
	        this.status = this.convertValues(source["status"], installer.GameStatus);
	        this.last = this.convertValues(source["last"], installer.State);
	        this.dirty = source["dirty"];
	        this.busy = source["busy"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class LegacyImportOptions {
	    profiles: boolean;
	    token: boolean;
	    gamePath: boolean;
	
	    static createFrom(source: any = {}) {
	        return new LegacyImportOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.profiles = source["profiles"];
	        this.token = source["token"];
	        this.gamePath = source["gamePath"];
	    }
	}
	export class TokenStatus {
	    hasToken: boolean;
	    valid: boolean;
	    username: string;
	    problem: string;
	    message: string;
	
	    static createFrom(source: any = {}) {
	        return new TokenStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.hasToken = source["hasToken"];
	        this.valid = source["valid"];
	        this.username = source["username"];
	        this.problem = source["problem"];
	        this.message = source["message"];
	    }
	}
	export class LegacyImportResult {
	    profiles: number;
	    mods: number;
	    token: TokenStatus;
	    tokenTried: boolean;
	    gamePath: boolean;
	    bootstrap: Bootstrap;
	
	    static createFrom(source: any = {}) {
	        return new LegacyImportResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.profiles = source["profiles"];
	        this.mods = source["mods"];
	        this.token = this.convertValues(source["token"], TokenStatus);
	        this.tokenTried = source["tokenTried"];
	        this.gamePath = source["gamePath"];
	        this.bootstrap = this.convertValues(source["bootstrap"], Bootstrap);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ModDetail {
	    url: string;
	    provider: string;
	    name: string;
	    author: string;
	    summary: string;
	    description: string;
	    logo: string;
	    images: string[];
	    profileUrl: string;
	    homepage: string;
	    downloads: number;
	    subscribers: number;
	    rating: string;
	    ratingPct: number;
	    tags: string[];
	    approval: string;
	    added: number;
	    updated: number;
	    version: string;
	    fileSize: number;
	    fileDate: number;
	    changelog: string;
	    deps: DepRef[];
	    localPath: string;
	
	    static createFrom(source: any = {}) {
	        return new ModDetail(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.provider = source["provider"];
	        this.name = source["name"];
	        this.author = source["author"];
	        this.summary = source["summary"];
	        this.description = source["description"];
	        this.logo = source["logo"];
	        this.images = source["images"];
	        this.profileUrl = source["profileUrl"];
	        this.homepage = source["homepage"];
	        this.downloads = source["downloads"];
	        this.subscribers = source["subscribers"];
	        this.rating = source["rating"];
	        this.ratingPct = source["ratingPct"];
	        this.tags = source["tags"];
	        this.approval = source["approval"];
	        this.added = source["added"];
	        this.updated = source["updated"];
	        this.version = source["version"];
	        this.fileSize = source["fileSize"];
	        this.fileDate = source["fileDate"];
	        this.changelog = source["changelog"];
	        this.deps = this.convertValues(source["deps"], DepRef);
	        this.localPath = source["localPath"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class OpenDialogOptions {
	    title: string;
	    directory: boolean;
	    multiple: boolean;
	    defaultPath: string;
	    filters: DialogFilter[];
	
	    static createFrom(source: any = {}) {
	        return new OpenDialogOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.title = source["title"];
	        this.directory = source["directory"];
	        this.multiple = source["multiple"];
	        this.defaultPath = source["defaultPath"];
	        this.filters = this.convertValues(source["filters"], DialogFilter);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SearchHit {
	    url: string;
	    name: string;
	    author: string;
	    summary: string;
	    logo: string;
	    downloads: number;
	    approval: string;
	    tags: string[];
	    updated: number;
	
	    static createFrom(source: any = {}) {
	        return new SearchHit(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.name = source["name"];
	        this.author = source["author"];
	        this.summary = source["summary"];
	        this.logo = source["logo"];
	        this.downloads = source["downloads"];
	        this.approval = source["approval"];
	        this.tags = source["tags"];
	        this.updated = source["updated"];
	    }
	}
	export class SearchResult {
	    hits: SearchHit[];
	    total: number;
	
	    static createFrom(source: any = {}) {
	        return new SearchResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.hits = this.convertValues(source["hits"], SearchHit);
	        this.total = source["total"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SettingsPatch {
	    language?: string;
	    checkAppUpdates?: boolean;
	    autoUpdateMods?: boolean;
	    moddedTag?: boolean;
	    disabledLints?: string[];
	
	    static createFrom(source: any = {}) {
	        return new SettingsPatch(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.language = source["language"];
	        this.checkAppUpdates = source["checkAppUpdates"];
	        this.autoUpdateMods = source["autoUpdateMods"];
	        this.moddedTag = source["moddedTag"];
	        this.disabledLints = source["disabledLints"];
	    }
	}
	
	export class SubscribedMod {
	    url: string;
	    name: string;
	    author: string;
	    summary: string;
	    logo: string;
	    downloads: number;
	    approval: string;
	    tags: string[];
	    updated: number;
	    inProfile: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SubscribedMod(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.name = source["name"];
	        this.author = source["author"];
	        this.summary = source["summary"];
	        this.logo = source["logo"];
	        this.downloads = source["downloads"];
	        this.approval = source["approval"];
	        this.tags = source["tags"];
	        this.updated = source["updated"];
	        this.inProfile = source["inProfile"];
	    }
	}

}

export namespace drg {
	
	export class Installation {
	    root: string;
	    kind: string;
	
	    static createFrom(source: any = {}) {
	        return new Installation(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.root = source["root"];
	        this.kind = source["kind"];
	    }
	}

}

export namespace importer {
	
	export class Result {
	    found: boolean;
	    configDir: string;
	    gamePak: string;
	    hasToken: boolean;
	    active: string;
	    profiles: profiles.Profile[];
	    modCount: number;
	
	    static createFrom(source: any = {}) {
	        return new Result(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.found = source["found"];
	        this.configDir = source["configDir"];
	        this.gamePak = source["gamePak"];
	        this.hasToken = source["hasToken"];
	        this.active = source["active"];
	        this.profiles = this.convertValues(source["profiles"], profiles.Profile);
	        this.modCount = source["modCount"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace installer {
	
	export class GameStatus {
	    modsPak: boolean;
	    modsPakSize: number;
	    hook: boolean;
	    directPaks: string[];
	    otherPaks: string[];
	
	    static createFrom(source: any = {}) {
	        return new GameStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.modsPak = source["modsPak"];
	        this.modsPakSize = source["modsPakSize"];
	        this.hook = source["hook"];
	        this.directPaks = source["directPaks"];
	        this.otherPaks = source["otherPaks"];
	    }
	}
	export class State {
	    profile: string;
	    fingerprint: string;
	    installedAt: number;
	    gameRoot: string;
	    integrated: number;
	    directPaks: string[];
	    localStamps?: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new State(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.profile = source["profile"];
	        this.fingerprint = source["fingerprint"];
	        this.installedAt = source["installedAt"];
	        this.gameRoot = source["gameRoot"];
	        this.integrated = source["integrated"];
	        this.directPaks = source["directPaks"];
	        this.localStamps = source["localStamps"];
	    }
	}

}

export namespace mods {
	
	export class ModioFile {
	    id: number;
	    modId: number;
	    version: string;
	    filename: string;
	    size: number;
	    md5: string;
	    dateAdded: number;
	    changelog: string;
	
	    static createFrom(source: any = {}) {
	        return new ModioFile(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.modId = source["modId"];
	        this.version = source["version"];
	        this.filename = source["filename"];
	        this.size = source["size"];
	        this.md5 = source["md5"];
	        this.dateAdded = source["dateAdded"];
	        this.changelog = source["changelog"];
	    }
	}
	export class Resolved {
	    url: string;
	    provider: string;
	    name: string;
	    author: string;
	    summary: string;
	    version: string;
	    approval: string;
	    requiredByAll: boolean;
	    tags: string[];
	    logo: string;
	    profileUrl: string;
	    modioId: number;
	    fileId: number;
	    latestFileId: number;
	    pinned: boolean;
	    size: number;
	    dateUpdated: number;
	    deps: string[];
	    localPath: string;
	    cached: boolean;
	    gone: boolean;
	    error?: string;
	    authError?: boolean;
	    pending?: boolean;
	    localStamp?: string;
	    localUpdated?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Resolved(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.provider = source["provider"];
	        this.name = source["name"];
	        this.author = source["author"];
	        this.summary = source["summary"];
	        this.version = source["version"];
	        this.approval = source["approval"];
	        this.requiredByAll = source["requiredByAll"];
	        this.tags = source["tags"];
	        this.logo = source["logo"];
	        this.profileUrl = source["profileUrl"];
	        this.modioId = source["modioId"];
	        this.fileId = source["fileId"];
	        this.latestFileId = source["latestFileId"];
	        this.pinned = source["pinned"];
	        this.size = source["size"];
	        this.dateUpdated = source["dateUpdated"];
	        this.deps = source["deps"];
	        this.localPath = source["localPath"];
	        this.cached = source["cached"];
	        this.gone = source["gone"];
	        this.error = source["error"];
	        this.authError = source["authError"];
	        this.pending = source["pending"];
	        this.localStamp = source["localStamp"];
	        this.localUpdated = source["localUpdated"];
	    }
	}

}

export namespace netcheck {
	
	export class Result {
	    id: string;
	    group: string;
	    host: string;
	    ok: boolean;
	    status: number;
	    latencyMs: number;
	    stage: string;
	    error: string;
	
	    static createFrom(source: any = {}) {
	        return new Result(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.group = source["group"];
	        this.host = source["host"];
	        this.ok = source["ok"];
	        this.status = source["status"];
	        this.latencyMs = source["latencyMs"];
	        this.stage = source["stage"];
	        this.error = source["error"];
	    }
	}

}

export namespace paths {
	
	export class Dirs {
	    config: string;
	    cache: string;
	    data: string;
	
	    static createFrom(source: any = {}) {
	        return new Dirs(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.config = source["config"];
	        this.cache = source["cache"];
	        this.data = source["data"];
	    }
	}

}

export namespace profiles {
	
	export class ModEntry {
	    url: string;
	    enabled: boolean;
	    required: boolean;
	    mode: string;
	
	    static createFrom(source: any = {}) {
	        return new ModEntry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.enabled = source["enabled"];
	        this.required = source["required"];
	        this.mode = source["mode"];
	    }
	}
	export class Profile {
	    name: string;
	    mods: ModEntry[];
	
	    static createFrom(source: any = {}) {
	        return new Profile(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.mods = this.convertValues(source["mods"], ModEntry);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Data {
	    version: number;
	    active: string;
	    profiles: Profile[];
	
	    static createFrom(source: any = {}) {
	        return new Data(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.version = source["version"];
	        this.active = source["active"];
	        this.profiles = this.convertValues(source["profiles"], Profile);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	

}

export namespace steam {
	
	export class User {
	    id: string;
	    name: string;
	    hasGame: boolean;
	    hasFlag: boolean;
	    launchOptions: string;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new User(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.hasGame = source["hasGame"];
	        this.hasFlag = source["hasFlag"];
	        this.launchOptions = source["launchOptions"];
	        this.error = source["error"];
	    }
	}
	export class Status {
	    supported: boolean;
	    steamRunning: boolean;
	    users: User[];
	    configured: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Status(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.supported = source["supported"];
	        this.steamRunning = source["steamRunning"];
	        this.users = this.convertValues(source["users"], User);
	        this.configured = source["configured"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace translate {
	
	export class Result {
	    texts: string[];
	    provider: string;
	    detected: string;
	
	    static createFrom(source: any = {}) {
	        return new Result(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.texts = source["texts"];
	        this.provider = source["provider"];
	        this.detected = source["detected"];
	    }
	}

}

export namespace update {
	
	export class Release {
	    tag: string;
	    version: string;
	    notes: string;
	    url: string;
	    assetUrl: string;
	    assetSize: number;
	    newer: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Release(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.tag = source["tag"];
	        this.version = source["version"];
	        this.notes = source["notes"];
	        this.url = source["url"];
	        this.assetUrl = source["assetUrl"];
	        this.assetSize = source["assetSize"];
	        this.newer = source["newer"];
	    }
	}

}

