
// jsClipper uses X/Y instead of x/y...
function toClipperCoordinates(polygon){
	var clone = [];
	for(var i=0; i<polygon.length; i++){
		clone.push({
			X: polygon[i].x,
			Y: polygon[i].y
		});
	}
	
	return clone;
};

function toNestCoordinates(polygon, scale){
	var clone = [];
	for(var i=0; i<polygon.length; i++){
		clone.push({
			x: polygon[i].X/scale,
			y: polygon[i].Y/scale
		});
	}
	
	return clone;
};

function rotatePolygon(polygon, degrees){
	var rotated = [];
	var angle = degrees * Math.PI / 180;
	for(var i=0; i<polygon.length; i++){
		var x = polygon[i].x;
		var y = polygon[i].y;
		var x1 = x*Math.cos(angle)-y*Math.sin(angle);
		var y1 = x*Math.sin(angle)+y*Math.cos(angle);
						
		rotated.push({x:x1, y:y1});
	}
	
	if(polygon.children && polygon.children.length > 0){
		rotated.children = [];
		for(var j=0; j<polygon.children.length; j++){
			rotated.children.push(rotatePolygon(polygon.children[j], degrees));
		}
	}
	
	return rotated;
};

function PlacementWorker(binPolygon, paths, ids, rotations, config, nfpCache){
	this.binPolygon = binPolygon;
	this.paths = paths;
	this.ids = ids;
	this.rotations = rotations;
	this.config = config;
	this.nfpCache = nfpCache || {};
	
	// return a placement for the paths/rotations given
	// happens inside a webworker
	this.placePaths = function(paths){

		var envObj = (typeof global !== 'undefined' && global.env) ? global.env : (typeof window !== 'undefined' && window.global && window.global.env ? window.global.env : (typeof window !== 'undefined' && window.env ? window.env : {}));
		var self = envObj.self || this;

		if(!self.binPolygon){
			return null;
		}		
		
		var i, j, k, m, n, path;
		
		// rotate paths by given rotation
		var rotated = [];
		for(i=0; i<paths.length; i++){
			var r = rotatePolygon(paths[i], paths[i].rotation);
			r.rotation = paths[i].rotation;
			r.source = paths[i].source;
			r.id = paths[i].id;
			r.nfp_id = paths[i].nfp_id;
			if(paths[i].fixed_position)r.fixed_position=paths[i].fixed_position;
			if (paths[i].allowed_rotations) r.allowed_rotations = paths[i].allowed_rotations;
			rotated.push(r);
		}
		
		paths = rotated;
		
		var allplacements = [];
		var fitness = 0, rankSum = [], binCount = 0;
		var binarea = Math.abs(GeometryUtil.polygonArea(self.binPolygon));
		var key, nfp;
		var policy = {edge:self.config.placementOrientation || 'auto',objective:self.config.placementObjective || 'legacy'};
		var legacy = policy.objective === 'legacy';
		var binBounds = GeometryUtil.getPolygonBounds(self.binPolygon), totalPaths = paths.length, binRegions = new Map();
		
		while(paths.length > 0){
			
			var placed = [];
			var placements = [];
			var obstacleRegions = new Map();
			var placedBounds = null, sheetWidth = null, movableBounds = null;
			fitness += 1; // add 1 for each new bin opened (lower fitness is better)
			paths=paths.filter(function(p){
				if(!p.fixed_position)return true;
				var f=p.fixed_position;placed.push(p);placements.push({x:f.x,y:f.y,id:p.id,rotation:p.rotation});
				placedBounds=NestingOrientation.merge(placedBounds,NestingOrientation.bounds(GeometryUtil.getPolygonBounds(p),f.x,f.y));
				return false;
			});
			var compactFixed = self.config.compactFixed && placed.length > 0;

			for(i=0; i<paths.length; i++){
				path = paths[i];
				
				// inner NFP
				key = JSON.stringify({A:-1,B:path.nfp_id ?? path.id,inside:true,Arotation:0,Brotation:path.rotation});
				var binNfp = self.nfpCache[key];
				
				// part unplaceable, skip
				if(!binNfp || binNfp.length == 0){
					continue;
				}
				
				// ensure all necessary NFPs exist
				var error = false;
				for(j=0; j<placed.length; j++){			
					key = JSON.stringify({A:placed[j].nfp_id ?? placed[j].id,B:path.nfp_id ?? path.id,inside:false,Arotation:placed[j].rotation,Brotation:path.rotation});
					nfp = self.nfpCache[key];
										
					if(!nfp || nfp.length === 0){
						error = true;
						break;
					}	
				}
				
				// part unplaceable, skip
				if(error){
					continue;
				}
				
				var position = null;
				var pathBounds = GeometryUtil.getPolygonBounds(path), bestScore = null, chosenBounds = null;
				if(placed.length == 0){
					for(j=0; j<binNfp.length; j++){
						for(k=0; k<binNfp[j].length; k++){
							var firstX=binNfp[j][k].x-path[0].x, firstY=binNfp[j][k].y-path[0].y;
							var firstBounds=NestingOrientation.bounds(pathBounds,firstX,firstY);
							var firstScore=legacy?[firstX]:NestingOrientation.score(firstBounds,binBounds,policy);
							if(NestingOrientation.better(firstScore,bestScore)){
								bestScore=firstScore;chosenBounds=firstBounds;
								position = {
									x: binNfp[j][k].x-path[0].x,
									y: binNfp[j][k].y-path[0].y,
									id: path.id,
									rotation: path.rotation
								}
							}
						}
					}
					
					placements.push(position);
					placed.push(path);
					placedBounds=chosenBounds;
					
					continue;
				}
				
				var regionKey=JSON.stringify([path.nfp_id ?? path.id,path.rotation]);
				var clipperBinNfp=binRegions.get(regionKey);
				if(!clipperBinNfp){
					clipperBinNfp=binNfp.map(toClipperCoordinates);
					ClipperLib.JS.ScaleUpPaths(clipperBinNfp,self.config.clipperScale);
					binRegions.set(regionKey,clipperBinNfp);
				}
				
				var clipper = new ClipperLib.Clipper();
				var combinedNfp = new ClipperLib.Paths();
				var prefix=obstacleRegions.get(regionKey);
				// Previous union and new obstacles are separate fill sets: opposite winding
				// cannot cancel an already occupied region. Only the placed prefix is reused.
				if(prefix)clipper.AddPaths(prefix.paths,ClipperLib.PolyType.ptClip,true);
				for(j=prefix?prefix.count:0; j<placed.length; j++){			
					key = JSON.stringify({A:placed[j].nfp_id ?? placed[j].id,B:path.nfp_id ?? path.id,inside:false,Arotation:placed[j].rotation,Brotation:path.rotation});
					nfp = self.nfpCache[key];
										
					if(!nfp || nfp.length === 0){
						continue;
					}
					
					for(k=0; k<nfp.length; k++){
						var clone = toClipperCoordinates(nfp[k]);
						for(m=0; m<clone.length; m++){
							clone[m].X += placements[j].x;
							clone[m].Y += placements[j].y;
						}
						
						ClipperLib.JS.ScaleUpPath(clone, self.config.clipperScale);
						clone = ClipperLib.Clipper.CleanPolygon(clone, 0.0001*self.config.clipperScale);
						var area = Math.abs(ClipperLib.Clipper.Area(clone));
						if(clone.length > 2 && area > 0.1*self.config.clipperScale*self.config.clipperScale){
							clipper.AddPath(clone, ClipperLib.PolyType.ptSubject, true);
						}
					}		
				}
				
				if(!clipper.Execute(ClipperLib.ClipType.ctUnion, combinedNfp, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)){
					continue;
				}
				obstacleRegions.set(regionKey,{count:placed.length,paths:combinedNfp});
				
				// difference with bin polygon
				var finalNfp = new ClipperLib.Paths();
				clipper = new ClipperLib.Clipper();
				
				clipper.AddPaths(combinedNfp, ClipperLib.PolyType.ptClip, true);
				clipper.AddPaths(clipperBinNfp, ClipperLib.PolyType.ptSubject, true);
				if(!clipper.Execute(ClipperLib.ClipType.ctDifference, finalNfp, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)){
					continue;
				}
				
				finalNfp = ClipperLib.Clipper.CleanPolygons(finalNfp, 0.0001*self.config.clipperScale);
				
				for(j=0; j<finalNfp.length; j++){
					var area = Math.abs(ClipperLib.Clipper.Area(finalNfp[j]));
					if(finalNfp[j].length < 3 || area < 0.1*self.config.clipperScale*self.config.clipperScale){
						finalNfp.splice(j,1);
						j--;
					}
				}
				
				if(!finalNfp || finalNfp.length == 0){
					continue;
				}
				
				var f = [];
				for(j=0; j<finalNfp.length; j++){
					// back to normal scale
					f.push(toNestCoordinates(finalNfp[j], self.config.clipperScale));
				}
				finalNfp = f;
				
				var nf, area, shiftvector;

				for(j=0; j<finalNfp.length; j++){
					nf = finalNfp[j];
					if(Math.abs(GeometryUtil.polygonArea(nf)) < 2){
						continue;
					}
					
					for(k=0; k<nf.length; k++){
						shiftvector = {
							x: nf[k].x-path[0].x,
							y: nf[k].y-path[0].y,
							id: path.id,
							rotation: path.rotation,
							nfp: combinedNfp
						};
						
						var rectbounds = NestingOrientation.merge(placedBounds,NestingOrientation.bounds(pathBounds,shiftvector.x,shiftvector.y));
						var candidateScore=legacy?[rectbounds.width*2+rectbounds.height]:NestingOrientation.score(rectbounds,binBounds,policy);
						if(compactFixed){
							var moving=NestingOrientation.merge(movableBounds,NestingOrientation.bounds(pathBounds,shiftvector.x,shiftvector.y));
							candidateScore=candidateScore.concat(NestingOrientation.score(moving,binBounds,policy));
						}
						if(legacy)candidateScore.push(shiftvector.x);
						if(NestingOrientation.better(candidateScore,bestScore)){
							bestScore=candidateScore;chosenBounds=rectbounds;
							sheetWidth = rectbounds.width;
							position = shiftvector;
						}
					}
				}
				if(position){
					placed.push(path);
					placements.push(position);
					placedBounds=chosenBounds;
					movableBounds=NestingOrientation.merge(movableBounds,NestingOrientation.bounds(pathBounds,position.x,position.y));
				}
			}
			
			if(legacy && sheetWidth){
				fitness += sheetWidth/binarea;
			} else if(!legacy && placedBounds){
				fitness += NestingOrientation.fitness(placedBounds,binBounds,policy,totalPaths);
			}
			
			for(i=0; i<placed.length; i++){
				var index = paths.indexOf(placed[i]);
				if(index >= 0){
					paths.splice(index,1);
				}
			}
			
			if(placements && placements.length > 0){
				allplacements.push(placements);
				binCount++;
				var rank = NestingOrientation.score(placedBounds,binBounds,policy);
				rank.forEach(function(value,index){rankSum[index]=(rankSum[index]||0)+value;});
			}
			else{
				break; // something went wrong
			}
		}
		
		// there were parts that couldn't be placed
		fitness += (legacy ? 2 : totalPaths+1)*paths.length;
		
		return {placements: allplacements, fitness: fitness, rank:[paths.length,binCount].concat(rankSum), paths: paths, area: binarea };
	};

}
(typeof window !== 'undefined' ? window : self).PlacementWorker = PlacementWorker;

// clipperjs uses alerts for warnings
function alert(message) { 
    console.log('alert: ', message);
}
